package httpapi

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"sellora/api/internal/config"
	"sellora/api/internal/service"
	"sellora/api/internal/store"
)

func doJSON(t *testing.T, app interface{ Test(*http.Request, ...int) (*http.Response, error) }, method, path, token string, body any) (int, map[string]any) {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := app.Test(req, -1)
	if err != nil {
		t.Fatalf("%s %s failed: %v", method, path, err)
	}
	defer resp.Body.Close()

	var out map[string]any
	_ = json.NewDecoder(resp.Body).Decode(&out)
	return resp.StatusCode, out
}

func TestBookkeepingEndpointsRoundtrip(t *testing.T) {
	dir := t.TempDir()
	st, err := store.Open(filepath.Join(dir, "http_test.db"))
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })

	cfg := config.Config{
		DataDir:           dir,
		AIMode:            "mock",
		AllowMock:         true,
		PPhFinalRate:      0.005,
		PPhFinalThreshold: 500000000,
	}
	svc := service.New(cfg, st, nil)
	app := NewApp(cfg, svc)

	// 1. Register UMKM test account to get owner session token
	code, regResp := doJSON(t, app, http.MethodPost, "/api/v1/auth/register", "", map[string]string{
		"name":     "Warung HTTP Uji",
		"slug":     "warung-http-uji",
		"password": "password123",
	})
	if code != http.StatusCreated {
		t.Fatalf("register status = %d, want 201 (%v)", code, regResp)
	}
	regData := regResp["data"].(map[string]any)
	token := regData["token"].(string)

	// 2. Initial state
	code, _ = doJSON(t, app, http.MethodGet, "/api/v1/admin/bookkeeping/state", token, nil)
	if code != http.StatusOK {
		t.Fatalf("GET /bookkeeping/state status = %d, want 200", code)
	}

	// 3. Load demo CSV data
	code, demoResp := doJSON(t, app, http.MethodPost, "/api/v1/admin/bookkeeping/demo", token, nil)
	if code != http.StatusCreated {
		t.Fatalf("POST /bookkeeping/demo status = %d, want 201 (%v)", code, demoResp)
	}

	// 4. Run bookkeeping agent (mock tool-calling) -> creates draft balanced journal
	code, agentResp := doJSON(t, app, http.MethodPost, "/api/v1/admin/bookkeeping/agent/run", token, nil)
	if code != http.StatusOK {
		t.Fatalf("POST /bookkeeping/agent/run status = %d, want 200 (%v)", code, agentResp)
	}
	agentData := agentResp["data"].(map[string]any)
	journals := agentData["journals"].([]any)
	if len(journals) == 0 {
		t.Fatalf("expected at least 1 draft journal after agent/run")
	}
	firstJournal := journals[0].(map[string]any)
	jid := int64(firstJournal["id"].(float64))
	if firstJournal["total_debit"].(float64) != firstJournal["total_credit"].(float64) {
		t.Fatalf("expected balanced draft journal, got debit=%v credit=%v", firstJournal["total_debit"], firstJournal["total_credit"])
	}

	// 5. Owner approves & locks journal
	code, approveResp := doJSON(t, app, http.MethodPost, fmt.Sprintf("/api/v1/admin/bookkeeping/journals/%d/approve", jid), token, map[string]string{
		"note": "disetujui tes http",
	})
	if code != http.StatusOK {
		t.Fatalf("POST /bookkeeping/journals/%d/approve status = %d, want 200 (%v)", jid, code, approveResp)
	}
	approved := approveResp["data"].(map[string]any)
	if approved["status"] != "locked" {
		t.Fatalf("expected journal status locked, got %v", approved["status"])
	}

	// 6. Toggle tax profile to Badan (non-OP)
	code, settingsResp := doJSON(t, app, http.MethodPost, "/api/v1/admin/bookkeeping/settings", token, map[string]bool{
		"is_orang_pribadi": false,
	})
	if code != http.StatusOK {
		t.Fatalf("POST /bookkeeping/settings status = %d, want 200 (%v)", code, settingsResp)
	}
	settingsData := settingsResp["data"].(map[string]any)
	pph := settingsData["pph"].(map[string]any)
	if pph["is_orang_pribadi"].(bool) {
		t.Fatalf("expected is_orang_pribadi=false after settings toggle")
	}
}
