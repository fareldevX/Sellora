// AiGatewayService: router AI yang konfigurasinya dibaca dari database
// (ai_providers / ai_api_keys / ai_routing_policies / ai_settings), dengan
// fallback ke .env (AI_MODE, LLM_*) lalu ke Mock.
//
// Alur satu panggilan: key ACTIVE di provider utama -> kalau 429/5xx/timeout
// key di-cooldown sebentar dan coba key lain -> provider fallback -> mock
// (kalau ALLOW_MOCK_FALLBACK=true atau AI_MODE=mock).
package service

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"sellora/api/internal/ai"
	"sellora/api/internal/aivault"
)

const aiConfigTTL = 45 * time.Second

type aiProviderRow struct {
	ID           int64
	Code         string
	Name         string
	BaseURL      string
	DefaultModel string
	Enabled      bool
	Priority     int
	TimeoutMS    int
}

type aiKeyRow struct {
	ID            int64
	ProviderID    int64
	Label         string
	Enc           string
	Last4         string
	Status        string
	CooldownUntil string
	ErrorCount    int
}

type aiPolicyRow struct {
	TaskType   string
	Primary    int64
	Fallback   int64
	Model      string
	Temp       float64
	MaxTokens  int
	IsActive   bool
	UpdatedAt  string
}

type aiRuntimeConfig struct {
	mode      string // live | mock
	quota     int
	providers map[int64]aiProviderRow
	ordered   []int64 // id provider enabled, urut priority
	keys      map[int64][]aiKeyRow
	policies  map[string]aiPolicyRow
}

type aiGateway struct {
	svc    *Service
	mu     sync.Mutex
	cfg    *aiRuntimeConfig
	loaded time.Time
	secret string
}

func newAIGateway(s *Service) *aiGateway {
	g := &aiGateway{svc: s}
	secret, path, err := aivault.LoadSecret(s.Cfg.DataDir, s.Cfg.AIVaultSecret)
	if err != nil {
		s.Logger.Printf("ai gateway: gagal siapkan vault secret: %v", err)
	} else {
		g.secret = secret
		if path != "" {
			s.Logger.Printf("ai gateway: AI_VAULT_SECRET kosong, pakai file %s", path)
		}
	}
	return g
}

func (g *aiGateway) key() []byte { return aivault.Key(g.secret) }

// invalidate dipanggil setiap admin menyimpan perubahan konfigurasi.
func (g *aiGateway) invalidate() {
	g.mu.Lock()
	g.loaded = time.Time{}
	g.mu.Unlock()
}

func (g *aiGateway) load() *aiRuntimeConfig {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.cfg != nil && time.Since(g.loaded) < aiConfigTTL {
		return g.cfg
	}
	cfg := &aiRuntimeConfig{
		mode:      g.svc.Cfg.AIMode,
		quota:     g.svc.Cfg.AIQuota,
		providers: map[int64]aiProviderRow{},
		keys:      map[int64][]aiKeyRow{},
		policies:  map[string]aiPolicyRow{},
	}
	db := g.svc.Store.DB
	if db != nil {
		rows, err := db.Query(`SELECT id, code, name, base_url, default_model, is_enabled, priority, timeout_ms FROM ai_providers`)
		if err == nil {
			for rows.Next() {
				var p aiProviderRow
				var enabled int
				if err := rows.Scan(&p.ID, &p.Code, &p.Name, &p.BaseURL, &p.DefaultModel, &enabled, &p.Priority, &p.TimeoutMS); err == nil {
					p.Enabled = enabled != 0
					cfg.providers[p.ID] = p
					if p.Enabled {
						cfg.ordered = append(cfg.ordered, p.ID)
					}
				}
			}
			rows.Close()
		}
		sort.Slice(cfg.ordered, func(i, j int) bool {
			a, b := cfg.providers[cfg.ordered[i]], cfg.providers[cfg.ordered[j]]
			if a.Priority != b.Priority {
				return a.Priority < b.Priority
			}
			return a.ID < b.ID
		})

		if krows, err := db.Query(`SELECT id, provider_id, label, key_encrypted, key_last4, status, cooldown_until, error_count
			FROM ai_api_keys ORDER BY id`); err == nil {
			for krows.Next() {
				var k aiKeyRow
				if err := krows.Scan(&k.ID, &k.ProviderID, &k.Label, &k.Enc, &k.Last4, &k.Status, &k.CooldownUntil, &k.ErrorCount); err == nil {
					cfg.keys[k.ProviderID] = append(cfg.keys[k.ProviderID], k)
				}
			}
			krows.Close()
		}

		if prows, err := db.Query(`SELECT task_type, COALESCE(primary_provider_id, 0), COALESCE(fallback_provider_id, 0),
			model, temperature, max_tokens, is_active, updated_at FROM ai_routing_policies`); err == nil {
			for prows.Next() {
				var p aiPolicyRow
				var active int
				if err := prows.Scan(&p.TaskType, &p.Primary, &p.Fallback, &p.Model, &p.Temp, &p.MaxTokens, &active, &p.UpdatedAt); err == nil {
					p.IsActive = active != 0
					cfg.policies[p.TaskType] = p
				}
			}
			prows.Close()
		}

		// Override dari panel admin; kosong = ikut .env.
		if srows, err := db.Query(`SELECT key, value FROM ai_settings`); err == nil {
			for srows.Next() {
				var k, v string
				if err := srows.Scan(&k, &v); err == nil {
					v = strings.TrimSpace(v)
					switch k {
					case "ai_mode":
						if v != "" {
							cfg.mode = strings.ToLower(v)
						}
					case "monthly_quota":
						var n int
						if _, err := fmt.Sscanf(v, "%d", &n); err == nil && n > 0 {
							cfg.quota = n
						}
					}
				}
			}
			srows.Close()
		}
	}
	g.cfg = cfg
	g.loaded = time.Now()
	return cfg
}

func (g *aiGateway) Mode() string {
	if g.load().mode == "live" {
		return "live"
	}
	return "mock"
}

// quota bulanan aktif (DB override -> .env).
func (g *aiGateway) monthlyQuota() int { return g.load().quota }

type aiCandidate struct {
	provider aiProviderRow
	key      aiKeyRow
	model    string
	temp     float64
	maxTok   int
}

// candidates: provider utama (dari policy) -> provider fallback -> provider lain
// (urut priority) sebagai cadangan, masing-masing dengan key yang siap pakai.
func (g *aiGateway) candidates(task string) []aiCandidate {
	cfg := g.load()
	var order []int64
	seen := map[int64]bool{}
	add := func(id int64) {
		if id == 0 || seen[id] {
			return
		}
		if _, ok := cfg.providers[id]; !ok {
			return
		}
		seen[id] = true
		order = append(order, id)
	}
	pol := cfg.policies[task]
	if pol.IsActive {
		add(pol.Primary)
		add(pol.Fallback)
	}
	for _, id := range cfg.ordered {
		add(id)
	}

	var out []aiCandidate
	for _, pid := range order {
		p := cfg.providers[pid]
		if !p.Enabled {
			continue
		}
		model := strings.TrimSpace(pol.Model)
		if model == "" {
			model = strings.TrimSpace(p.DefaultModel)
		}
		for _, k := range cfg.keys[pid] {
			if !keyReady(k, time.Now().UTC()) {
				continue
			}
			out = append(out, aiCandidate{provider: p, key: k, model: model, temp: pol.Temp, maxTok: pol.MaxTokens})
		}
	}
	return out
}

// keyReady: ACTIVE, atau COOLDOWN yang masa tunggunya sudah lewat.
func keyReady(k aiKeyRow, now time.Time) bool {
	switch k.Status {
	case "ACTIVE":
		return true
	case "COOLDOWN":
		if k.CooldownUntil == "" {
			return true
		}
		t, err := time.Parse(time.RFC3339, k.CooldownUntil)
		return err == nil && !now.Before(t)
	}
	return false
}

func (g *aiGateway) Plan(ctx context.Context, req ai.Request) ([]ai.Draft, error) {
	var out []ai.Draft
	err := g.attempt(ctx, "WEEKLY_CALENDAR", func(gen ai.Generator) error {
		var e error
		out, e = gen.Plan(ctx, req)
		return e
	})
	return out, err
}

func (g *aiGateway) Generate(ctx context.Context, req ai.Request) (ai.Draft, error) {
	var out ai.Draft
	task := "REGEN_SLOT"
	err := g.attempt(ctx, task, func(gen ai.Generator) error {
		var e error
		out, e = gen.Generate(ctx, req)
		return e
	})
	return out, err
}

func (g *aiGateway) attempt(ctx context.Context, task string, call func(ai.Generator) error) error {
	if g.load().mode != "live" {
		return call(ai.Mock{})
	}
	var lastErr error
	for _, cand := range g.candidates(task) {
		plain, err := aivault.Open(g.key(), cand.key.Enc)
		if err != nil {
			lastErr = err
			g.svc.Logger.Printf("ai gateway: key #%d tidak bisa didekripsi: %v", cand.key.ID, err)
			g.markCooldown(cand.key.ID, cand.key.ErrorCount)
			continue
		}
		timeout := cand.provider.TimeoutMS
		if timeout <= 0 {
			timeout = 30000
		}
		gen := ai.OpenAI{
			APIKey:      plain,
			Model:       cand.model,
			BaseURL:     cand.provider.BaseURL,
			Temperature: cand.temp,
			MaxTokens:   cand.maxTok,
			TimeoutMS:   timeout,
		}
		err = call(gen)
		if err == nil {
			g.markUsed(cand.key.ID)
			return nil
		}
		lastErr = err
		g.svc.Logger.Printf("ai gateway: %s via provider %s key #%d gagal: %v", task, cand.provider.Code, cand.key.ID, err)
		if ai.Retryable(err) {
			g.markCooldown(cand.key.ID, cand.key.ErrorCount)
		}
	}
	if g.svc.Cfg.AllowMock || lastErr == nil {
		g.svc.Logger.Printf("ai gateway: semua provider gagal / tidak ada key, fallback ke mock (%v)", lastErr)
		return call(ai.Mock{})
	}
	return fmt.Errorf("semua provider AI gagal: %w", lastErr)
}

func (g *aiGateway) markUsed(keyID int64) {
	db := g.svc.Store.DB
	if db == nil {
		return
	}
	_, _ = db.Exec(`UPDATE ai_api_keys SET last_used_at = ?, error_count = 0,
		status = CASE WHEN status = 'COOLDOWN' THEN 'ACTIVE' ELSE status END, cooldown_until = ''
		WHERE id = ?`, now(), keyID)
	g.invalidate()
}

// markCooldown: 5 menit x 2^error_count, maksimal 60 menit.
func (g *aiGateway) markCooldown(keyID int64, errCount int) {
	db := g.svc.Store.DB
	if db == nil {
		return
	}
	if errCount > 3 {
		errCount = 3
	}
	until := time.Now().UTC().Add(5 * time.Minute * time.Duration(1<<errCount)).Format(time.RFC3339)
	_, _ = db.Exec(`UPDATE ai_api_keys SET status = 'COOLDOWN', cooldown_until = ?, error_count = error_count + 1 WHERE id = ?`, until, keyID)
	g.invalidate()
}

// quotaInfo memakai override dari DB bila ada.
func (s *Service) aiMonthlyQuota() int { return s.AI.monthlyQuota() }

// ---------- Panel Super Admin: provider, key, routing, settings ----------

type AIProviderView struct {
	ID           int64  `json:"id"`
	Code         string `json:"code"`
	Name         string `json:"name"`
	BaseURL      string `json:"base_url"`
	DefaultModel string `json:"default_model"`
	IsEnabled    bool   `json:"is_enabled"`
	Priority     int    `json:"priority"`
	TimeoutMS    int    `json:"timeout_ms"`
	UpdatedAt    string `json:"updated_at"`
}

type AIKeyView struct {
	ID             int64  `json:"id"`
	ProviderID     int64  `json:"provider_id"`
	ProviderCode   string `json:"provider_code"`
	Label          string `json:"label"`
	MaskedKey      string `json:"masked_key"`
	Status         string `json:"status"`
	CooldownUntil  string `json:"cooldown_until"`
	ErrorCount     int    `json:"error_count"`
	LastUsedAt     string `json:"last_used_at"`
	LastTestedAt   string `json:"last_tested_at"`
	LastTestStatus string `json:"last_test_status"`
	CreatedBy      string `json:"created_by"`
	CreatedAt      string `json:"created_at"`
}

type AIRoutingView struct {
	TaskType       string  `json:"task_type"`
	PrimaryID      int64   `json:"primary_provider_id"`
	FallbackID     int64   `json:"fallback_provider_id"`
	Model          string  `json:"model"`
	Temperature    float64 `json:"temperature"`
	MaxTokens      int     `json:"max_tokens"`
	IsActive       bool    `json:"is_active"`
	UpdatedAt      string  `json:"updated_at"`
}

type AISettingsView struct {
	AIMode           string `json:"ai_mode"`
	AIModeEnv        string `json:"ai_mode_env"`
	MonthlyQuota     int    `json:"monthly_quota"`
	MonthlyQuotaEnv  int    `json:"monthly_quota_env"`
	AllowMock        bool   `json:"allow_mock_fallback"`
	VaultReady       bool   `json:"vault_ready"`
	VaultSource      string `json:"vault_source"`
}

type AIAdminOverview struct {
	Providers []AIProviderView `json:"providers"`
	Keys      []AIKeyView      `json:"keys"`
	Routing   []AIRoutingView  `json:"routing"`
	Settings  AISettingsView   `json:"settings"`
	Tasks     []string         `json:"tasks"`
}

// AIAdminOverview: semua data panel /admin/ai. key_encrypted tidak pernah ikut.
func (s *Service) AIAdminOverview() (AIAdminOverview, error) {
	db := s.Store.DB
	out := AIAdminOverview{Providers: []AIProviderView{}, Keys: []AIKeyView{}, Routing: []AIRoutingView{},
		Tasks: []string{"WEEKLY_CALENDAR", "REGEN_SLOT", "MENU_OCR"}}

	rows, err := db.Query(`SELECT id, code, name, base_url, default_model, is_enabled, priority, timeout_ms, updated_at FROM ai_providers ORDER BY priority, id`)
	if err != nil {
		return out, err
	}
	for rows.Next() {
		var p AIProviderView
		var en int
		if err := rows.Scan(&p.ID, &p.Code, &p.Name, &p.BaseURL, &p.DefaultModel, &en, &p.Priority, &p.TimeoutMS, &p.UpdatedAt); err != nil {
			rows.Close()
			return out, err
		}
		p.IsEnabled = en != 0
		out.Providers = append(out.Providers, p)
	}
	rows.Close()

	krows, err := db.Query(`SELECT k.id, k.provider_id, COALESCE(p.code, ''), k.label, k.key_last4, k.status,
		k.cooldown_until, k.error_count, k.last_used_at, k.last_tested_at, k.last_test_status, k.created_by, k.created_at
		FROM ai_api_keys k LEFT JOIN ai_providers p ON p.id = k.provider_id ORDER BY k.id DESC`)
	if err != nil {
		return out, err
	}
	for krows.Next() {
		var k AIKeyView
		var last4 string
		if err := krows.Scan(&k.ID, &k.ProviderID, &k.ProviderCode, &k.Label, &last4, &k.Status,
			&k.CooldownUntil, &k.ErrorCount, &k.LastUsedAt, &k.LastTestedAt, &k.LastTestStatus, &k.CreatedBy, &k.CreatedAt); err != nil {
			krows.Close()
			return out, err
		}
		k.MaskedKey = "••••" + last4
		out.Keys = append(out.Keys, k)
	}
	krows.Close()

	prows, err := db.Query(`SELECT task_type, COALESCE(primary_provider_id, 0), COALESCE(fallback_provider_id, 0),
		model, temperature, max_tokens, is_active, updated_at FROM ai_routing_policies ORDER BY id`)
	if err != nil {
		return out, err
	}
	for prows.Next() {
		var r AIRoutingView
		var active int
		if err := prows.Scan(&r.TaskType, &r.PrimaryID, &r.FallbackID, &r.Model, &r.Temperature, &r.MaxTokens, &active, &r.UpdatedAt); err != nil {
			prows.Close()
			return out, err
		}
		r.IsActive = active != 0
		out.Routing = append(out.Routing, r)
	}
	prows.Close()

	cfg := s.AI.load()
	out.Settings = AISettingsView{
		AIMode:          cfg.mode,
		AIModeEnv:       s.Cfg.AIMode,
		MonthlyQuota:    cfg.quota,
		MonthlyQuotaEnv: s.Cfg.AIQuota,
		AllowMock:       s.Cfg.AllowMock,
		VaultReady:      s.AI.secret != "",
		VaultSource:     "env AI_VAULT_SECRET / file data/.ai_vault_secret",
	}
	return out, nil
}

func (s *Service) AIUpdateProvider(actor string, id int64, in AIProviderView) (AIProviderView, error) {
	in.Name = strings.TrimSpace(in.Name)
	in.BaseURL = strings.TrimRight(strings.TrimSpace(in.BaseURL), "/")
	in.DefaultModel = strings.TrimSpace(in.DefaultModel)
	if in.Priority <= 0 {
		in.Priority = 100
	}
	if in.TimeoutMS <= 0 || in.TimeoutMS > 300000 {
		in.TimeoutMS = 30000
	}
	en := 0
	if in.IsEnabled {
		en = 1
	}
	res, err := s.Store.DB.Exec(`UPDATE ai_providers SET name = ?, base_url = ?, default_model = ?, is_enabled = ?,
		priority = ?, timeout_ms = ?, updated_at = ? WHERE id = ?`,
		in.Name, in.BaseURL, in.DefaultModel, en, in.Priority, in.TimeoutMS, now(), id)
	if err != nil {
		return AIProviderView{}, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return AIProviderView{}, ErrNotFound
	}
	s.AI.invalidate()
	_ = s.Audit(actor, "ai_provider_update", "ai_provider", id, in.Name,
		fmt.Sprintf("enabled=%v base_url=%s model=%s priority=%d", in.IsEnabled, in.BaseURL, in.DefaultModel, in.Priority))
	return s.aiProviderByID(id)
}

func (s *Service) aiProviderByID(id int64) (AIProviderView, error) {
	var p AIProviderView
	var en int
	err := s.Store.DB.QueryRow(`SELECT id, code, name, base_url, default_model, is_enabled, priority, timeout_ms, updated_at
		FROM ai_providers WHERE id = ?`, id).Scan(&p.ID, &p.Code, &p.Name, &p.BaseURL, &p.DefaultModel, &en, &p.Priority, &p.TimeoutMS, &p.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return p, ErrNotFound
	}
	p.IsEnabled = en != 0
	return p, err
}

func (s *Service) aiKeyByID(id int64) (aiKeyRow, aiProviderRow, error) {
	var k aiKeyRow
	var p aiProviderRow
	var en int
	err := s.Store.DB.QueryRow(`SELECT k.id, k.provider_id, k.label, k.key_encrypted, k.key_last4, k.status, k.cooldown_until, k.error_count,
		p.id, p.code, p.name, p.base_url, p.default_model, p.is_enabled, p.priority, p.timeout_ms
		FROM ai_api_keys k JOIN ai_providers p ON p.id = k.provider_id WHERE k.id = ?`, id).
		Scan(&k.ID, &k.ProviderID, &k.Label, &k.Enc, &k.Last4, &k.Status, &k.CooldownUntil, &k.ErrorCount,
			&p.ID, &p.Code, &p.Name, &p.BaseURL, &p.DefaultModel, &en, &p.Priority, &p.TimeoutMS)
	if errors.Is(err, sql.ErrNoRows) {
		return k, p, ErrNotFound
	}
	p.Enabled = en != 0
	return k, p, err
}

func (s *Service) AIAddKey(actor string, providerID int64, label, secret string) (AIKeyView, error) {
	secret = strings.TrimSpace(secret)
	label = strings.TrimSpace(label)
	if secret == "" {
		return AIKeyView{}, fmt.Errorf("%w: API key wajib diisi", ErrInvalid)
	}
	if _, err := s.aiProviderByID(providerID); err != nil {
		return AIKeyView{}, fmt.Errorf("%w: provider tidak ada", ErrInvalid)
	}
	enc, err := aivault.Seal(s.AI.key(), secret)
	if err != nil {
		return AIKeyView{}, err
	}
	last4 := secret
	if len(last4) > 4 {
		last4 = last4[len(last4)-4:]
	}
	if label == "" {
		label = "key"
	}
	res, err := s.Store.DB.Exec(`INSERT INTO ai_api_keys (provider_id, label, key_encrypted, key_last4, status, created_by, created_at)
		VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?)`, providerID, label, enc, last4, actor, now())
	if err != nil {
		return AIKeyView{}, err
	}
	id, _ := res.LastInsertId()
	s.AI.invalidate()
	// Audit tanpa nilai secret (cuma label + 4 karakter terakhir).
	_ = s.Audit(actor, "ai_key_add", "ai_key", id, label, "••••"+last4)
	return s.aiKeyViewByID(id)
}

func (s *Service) aiKeyViewByID(id int64) (AIKeyView, error) {
	var k AIKeyView
	var last4 string
	err := s.Store.DB.QueryRow(`SELECT k.id, k.provider_id, COALESCE(p.code, ''), k.label, k.key_last4, k.status,
		k.cooldown_until, k.error_count, k.last_used_at, k.last_tested_at, k.last_test_status, k.created_by, k.created_at
		FROM ai_api_keys k LEFT JOIN ai_providers p ON p.id = k.provider_id WHERE k.id = ?`, id).
		Scan(&k.ID, &k.ProviderID, &k.ProviderCode, &k.Label, &last4, &k.Status, &k.CooldownUntil, &k.ErrorCount,
			&k.LastUsedAt, &k.LastTestedAt, &k.LastTestStatus, &k.CreatedBy, &k.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return k, ErrNotFound
	}
	k.MaskedKey = "••••" + last4
	return k, err
}

// AITestKey: panggil provider pakai key ini (1 chat pendek), update last_tested_*.
func (s *Service) AITestKey(actor string, id int64) (AIKeyView, error) {
	k, p, err := s.aiKeyByID(id)
	if err != nil {
		return AIKeyView{}, err
	}
	plain, err := aivault.Open(s.AI.key(), k.Enc)
	if err != nil {
		status := "gagal: key tidak bisa didekripsi"
		s.markKeyTest(id, status)
		return s.aiKeyViewByID(id)
	}
	timeout := p.TimeoutMS
	if timeout <= 0 || timeout > 20000 {
		timeout = 20000
	}
	gen := ai.OpenAI{APIKey: plain, Model: p.DefaultModel, BaseURL: p.BaseURL, TimeoutMS: timeout}
	ctx, cancel := context.WithTimeout(context.Background(), time.Duration(timeout)*time.Millisecond)
	defer cancel()
	reply, err := gen.Ping(ctx)
	status := "ok"
	if err != nil {
		status = "gagal: " + truncate(err.Error(), 160)
	} else {
		status = "ok: " + truncate(strings.TrimSpace(reply), 60)
	}
	s.markKeyTest(id, status)
	if err == nil {
		// key terbukti hidup: pulihkan dari COOLDOWN.
		_, _ = s.Store.DB.Exec(`UPDATE ai_api_keys SET status = CASE WHEN status = 'COOLDOWN' THEN 'ACTIVE' ELSE status END,
			cooldown_until = '', error_count = 0 WHERE id = ?`, id)
	}
	s.AI.invalidate()
	_ = s.Audit(actor, "ai_key_test", "ai_key", id, k.Label, status)
	return s.aiKeyViewByID(id)
}

func (s *Service) markKeyTest(id int64, status string) {
	_, _ = s.Store.DB.Exec(`UPDATE ai_api_keys SET last_tested_at = ?, last_test_status = ? WHERE id = ?`, now(), status, id)
}

func (s *Service) AIToggleKey(actor string, id int64) (AIKeyView, error) {
	k, _, err := s.aiKeyByID(id)
	if err != nil {
		return AIKeyView{}, err
	}
	next := "ACTIVE"
	if k.Status == "ACTIVE" {
		next = "DISABLED"
	}
	_, err = s.Store.DB.Exec(`UPDATE ai_api_keys SET status = ?, cooldown_until = '' WHERE id = ?`, next, id)
	if err != nil {
		return AIKeyView{}, err
	}
	s.AI.invalidate()
	_ = s.Audit(actor, "ai_key_toggle", "ai_key", id, k.Label, "status -> "+next)
	return s.aiKeyViewByID(id)
}

func (s *Service) AIResetCooldown(actor string, id int64) (AIKeyView, error) {
	k, _, err := s.aiKeyByID(id)
	if err != nil {
		return AIKeyView{}, err
	}
	_, err = s.Store.DB.Exec(`UPDATE ai_api_keys SET status = 'ACTIVE', cooldown_until = '', error_count = 0 WHERE id = ?`, id)
	if err != nil {
		return AIKeyView{}, err
	}
	s.AI.invalidate()
	_ = s.Audit(actor, "ai_key_reset_cooldown", "ai_key", id, k.Label, "")
	return s.aiKeyViewByID(id)
}

func (s *Service) AIDeleteKey(actor string, id int64) error {
	k, _, err := s.aiKeyByID(id)
	if err != nil {
		return err
	}
	if _, err := s.Store.DB.Exec(`DELETE FROM ai_api_keys WHERE id = ?`, id); err != nil {
		return err
	}
	s.AI.invalidate()
	return s.Audit(actor, "ai_key_delete", "ai_key", id, k.Label, "••••"+k.Last4)
}

func (s *Service) AIUpdateRouting(actor string, in AIRoutingView) (AIRoutingView, error) {
	task := strings.ToUpper(strings.TrimSpace(in.TaskType))
	if task == "" {
		return AIRoutingView{}, fmt.Errorf("%w: task_type wajib", ErrInvalid)
	}
	if in.Temperature < 0 || in.Temperature > 2 {
		in.Temperature = 0.7
	}
	if in.MaxTokens <= 0 {
		in.MaxTokens = 1200
	}
	active := 0
	if in.IsActive {
		active = 1
	}
	_, err := s.Store.DB.Exec(`INSERT INTO ai_routing_policies (task_type, primary_provider_id, fallback_provider_id, model, temperature, max_tokens, is_active, updated_at)
		VALUES (?, NULLIF(?, 0), NULLIF(?, 0), ?, ?, ?, ?, ?)
		ON CONFLICT(task_type) DO UPDATE SET primary_provider_id = excluded.primary_provider_id,
			fallback_provider_id = excluded.fallback_provider_id, model = excluded.model,
			temperature = excluded.temperature, max_tokens = excluded.max_tokens, is_active = excluded.is_active, updated_at = excluded.updated_at`,
		task, in.PrimaryID, in.FallbackID, strings.TrimSpace(in.Model), in.Temperature, in.MaxTokens, active, now())
	if err != nil {
		return AIRoutingView{}, err
	}
	s.AI.invalidate()
	_ = s.Audit(actor, "ai_routing_update", "ai_routing", 0, task,
		fmt.Sprintf("primary=%d fallback=%d model=%s temp=%.2f max_tokens=%d active=%v", in.PrimaryID, in.FallbackID, in.Model, in.Temperature, in.MaxTokens, in.IsActive))
	var out AIRoutingView
	var a int
	err = s.Store.DB.QueryRow(`SELECT task_type, COALESCE(primary_provider_id,0), COALESCE(fallback_provider_id,0), model, temperature, max_tokens, is_active, updated_at
		FROM ai_routing_policies WHERE task_type = ?`, task).Scan(&out.TaskType, &out.PrimaryID, &out.FallbackID, &out.Model, &out.Temperature, &out.MaxTokens, &a, &out.UpdatedAt)
	out.IsActive = a != 0
	return out, err
}

// AIUpdateSettings: toggle AI_MODE (live/mock) + kuota bulanan default UMKM.
func (s *Service) AIUpdateSettings(actor, mode string, quota int) (AISettingsView, error) {
	mode = strings.ToLower(strings.TrimSpace(mode))
	if mode != "" && mode != "live" && mode != "mock" {
		return AISettingsView{}, fmt.Errorf("%w: ai_mode harus live atau mock", ErrInvalid)
	}
	if quota < 0 || quota > 10000 {
		return AISettingsView{}, fmt.Errorf("%w: monthly_quota tidak wajar", ErrInvalid)
	}
	upsert := func(k, v string) error {
		_, err := s.Store.DB.Exec(`INSERT INTO ai_settings (key, value, updated_at) VALUES (?, ?, ?)
			ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`, k, v, now())
		return err
	}
	if mode != "" {
		if err := upsert("ai_mode", mode); err != nil {
			return AISettingsView{}, err
		}
	}
	if quota > 0 {
		if err := upsert("monthly_quota", fmt.Sprint(quota)); err != nil {
			return AISettingsView{}, err
		}
	}
	s.AI.invalidate()
	_ = s.Audit(actor, "ai_settings_update", "ai_settings", 0, "ai", fmt.Sprintf("ai_mode=%s monthly_quota=%d", mode, quota))
	ov, err := s.AIAdminOverview()
	return ov.Settings, err
}
