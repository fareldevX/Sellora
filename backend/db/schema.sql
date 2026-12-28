-- Skema awal Sellora MVP (SQLite).
-- Semua timestamp berupa teks RFC3339 UTC supaya bisa dibandingkan langsung di SQL.

CREATE TABLE IF NOT EXISTS businesses (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  category    TEXT NOT NULL DEFAULT '',
  city        TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  tone        TEXT NOT NULL DEFAULT 'ramah',
  whatsapp    TEXT NOT NULL DEFAULT '',
  slug        TEXT NOT NULL DEFAULT '',
  address     TEXT NOT NULL DEFAULT '',
  open_hours  TEXT NOT NULL DEFAULT '',
  brand_color TEXT NOT NULL DEFAULT '#4c1d95',
  logo_path   TEXT NOT NULL DEFAULT '',
  is_directory_visible INTEGER NOT NULL DEFAULT 1,
  verification_status TEXT NOT NULL DEFAULT 'pending',
  verified_at TEXT NOT NULL DEFAULT '',
  verified_by TEXT NOT NULL DEFAULT '',
  rejection_reason TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  price       INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  photo_path  TEXT NOT NULL DEFAULT '',
  available   INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_products_business ON products(business_id);

CREATE TABLE IF NOT EXISTS content_templates (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  layout     TEXT NOT NULL DEFAULT 'promo',
  bg_color   TEXT NOT NULL DEFAULT '#ffffff',
  text_color TEXT NOT NULL DEFAULT '#111827',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS social_accounts (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id      INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  platform         TEXT NOT NULL CHECK (platform IN ('instagram', 'facebook')),
  account_name     TEXT NOT NULL DEFAULT '',
  external_id      TEXT NOT NULL DEFAULT '',
  access_token     TEXT NOT NULL DEFAULT '',
  token_expires_at TEXT NOT NULL DEFAULT '',
  status           TEXT NOT NULL DEFAULT 'active',
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (business_id, platform)
);

-- Antrean publikasi = baris berstatus 'scheduled' dengan scheduled_at <= sekarang.
CREATE TABLE IF NOT EXISTS content_posts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id   INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  product_id    INTEGER REFERENCES products(id) ON DELETE SET NULL,
  template_id   INTEGER REFERENCES content_templates(id) ON DELETE SET NULL,
  platform      TEXT NOT NULL DEFAULT 'instagram',
  hook          TEXT NOT NULL DEFAULT '',
  caption       TEXT NOT NULL DEFAULT '',
  hashtags      TEXT NOT NULL DEFAULT '',
  local_moment  TEXT NOT NULL DEFAULT '',
  day_index     INTEGER NOT NULL DEFAULT 0,
  post_time     TEXT NOT NULL DEFAULT '',
  content_type  TEXT NOT NULL DEFAULT '',
  visual_text   TEXT NOT NULL DEFAULT '',
  scheduled_at  TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'draft'
                CHECK (status IN ('draft', 'approved', 'scheduled', 'posted', 'failed', 'archived')),
  poster_path   TEXT NOT NULL DEFAULT '',
  rendered_poster_url TEXT NOT NULL DEFAULT '',
  badge_text    TEXT NOT NULL DEFAULT '',
  remote_post_id TEXT NOT NULL DEFAULT '',
  error_message TEXT NOT NULL DEFAULT '',
  show_on_directory INTEGER NOT NULL DEFAULT 0,
  hidden_from_directory INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_posts_business ON content_posts(business_id);
CREATE INDEX IF NOT EXISTS idx_posts_due ON content_posts(status, scheduled_at);

-- Kuota & log pemakaian AI per UMKM (batas bulanan dihitung dari sini).
CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  action      TEXT NOT NULL DEFAULT '',
  mode        TEXT NOT NULL DEFAULT 'mock',
  ok          INTEGER NOT NULL DEFAULT 1,
  note        TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_business ON ai_usage_logs(business_id, created_at);

CREATE TABLE IF NOT EXISTS approval_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id     INTEGER NOT NULL REFERENCES content_posts(id) ON DELETE CASCADE,
  actor       TEXT NOT NULL DEFAULT 'system',
  from_status TEXT NOT NULL DEFAULT '',
  to_status   TEXT NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_logs_post ON approval_logs(post_id);

-- Sesi login (token bearer). role: UMKM_OWNER | SUPER_ADMIN.
-- business_id boleh NULL untuk sesi SUPER_ADMIN.
CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,
  business_id INTEGER REFERENCES businesses(id) ON DELETE CASCADE,
  role        TEXT NOT NULL DEFAULT 'UMKM_OWNER',
  actor_name  TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Akun pengelola platform (Super Admin).
CREATE TABLE IF NOT EXISTS platform_admins (
  username    TEXT PRIMARY KEY,
  name        TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Jejak aksi Super Admin (verifikasi, tolak, suspend, moderasi konten).
CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id    TEXT NOT NULL DEFAULT '',
  actor       TEXT NOT NULL DEFAULT '',
  action      TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT '',
  target_id   INTEGER NOT NULL DEFAULT 0,
  target_name TEXT NOT NULL DEFAULT '',
  note        TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON admin_audit_logs(created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_businesses_slug ON businesses(slug) WHERE slug != '';

-- Tahap 7: AI Settings & API Key Manager (khusus Super Admin).
CREATE TABLE IF NOT EXISTS ai_providers (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL DEFAULT '',
  base_url      TEXT NOT NULL DEFAULT '',
  default_model TEXT NOT NULL DEFAULT '',
  is_enabled    INTEGER NOT NULL DEFAULT 1,
  priority      INTEGER NOT NULL DEFAULT 100,
  timeout_ms    INTEGER NOT NULL DEFAULT 30000,
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- key_encrypted = AES-256-GCM (base64 nonce+ciphertext), TIDAK pernah dikirim ke frontend.
CREATE TABLE IF NOT EXISTS ai_api_keys (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id      INTEGER NOT NULL REFERENCES ai_providers(id) ON DELETE CASCADE,
  label            TEXT NOT NULL DEFAULT '',
  key_encrypted    TEXT NOT NULL,
  key_last4        TEXT NOT NULL DEFAULT '',
  status           TEXT NOT NULL DEFAULT 'ACTIVE',
  cooldown_until   TEXT NOT NULL DEFAULT '',
  error_count      INTEGER NOT NULL DEFAULT 0,
  last_used_at     TEXT NOT NULL DEFAULT '',
  last_tested_at   TEXT NOT NULL DEFAULT '',
  last_test_status TEXT NOT NULL DEFAULT '',
  created_by       TEXT NOT NULL DEFAULT '',
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_ai_keys_provider ON ai_api_keys(provider_id, status);

CREATE TABLE IF NOT EXISTS ai_routing_policies (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  task_type            TEXT NOT NULL UNIQUE,
  primary_provider_id  INTEGER REFERENCES ai_providers(id) ON DELETE SET NULL,
  fallback_provider_id INTEGER REFERENCES ai_providers(id) ON DELETE SET NULL,
  model                TEXT NOT NULL DEFAULT '',
  temperature          REAL NOT NULL DEFAULT 0.7,
  max_tokens           INTEGER NOT NULL DEFAULT 1200,
  is_active            INTEGER NOT NULL DEFAULT 1,
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Override runtime dari panel admin; value kosong = pakai .env.
CREATE TABLE IF NOT EXISTS ai_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Pembukuan UMKM & Agen Tool Calling (tambahan non-destruktif).
CREATE TABLE IF NOT EXISTS bookkeeping_mutations (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id   INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  tx_date       TEXT NOT NULL DEFAULT '',
  description   TEXT NOT NULL DEFAULT '',
  reference     TEXT NOT NULL DEFAULT '',
  amount        INTEGER NOT NULL DEFAULT 0,
  direction     TEXT NOT NULL DEFAULT 'in' CHECK (direction IN ('in', 'out')),
  channel       TEXT NOT NULL DEFAULT 'bank',
  match_status  TEXT NOT NULL DEFAULT 'uncategorized' CHECK (match_status IN ('matched', 'mismatch', 'uncategorized')),
  matched_tx_id INTEGER NOT NULL DEFAULT 0,
  category      TEXT NOT NULL DEFAULT '',
  note          TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_bk_mutations_biz ON bookkeeping_mutations(business_id, tx_date);

CREATE TABLE IF NOT EXISTS bookkeeping_sales (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id         INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  tx_date             TEXT NOT NULL DEFAULT '',
  reference           TEXT NOT NULL DEFAULT '',
  item_name           TEXT NOT NULL DEFAULT '',
  product_id          INTEGER NOT NULL DEFAULT 0,
  qty                 INTEGER NOT NULL DEFAULT 1,
  amount              INTEGER NOT NULL DEFAULT 0,
  fee                 INTEGER NOT NULL DEFAULT 0,
  net_amount          INTEGER NOT NULL DEFAULT 0,
  channel             TEXT NOT NULL DEFAULT 'pos',
  match_status        TEXT NOT NULL DEFAULT 'uncategorized' CHECK (match_status IN ('matched', 'mismatch', 'uncategorized')),
  matched_mutation_id INTEGER NOT NULL DEFAULT 0,
  category            TEXT NOT NULL DEFAULT '',
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_bk_sales_biz ON bookkeeping_sales(business_id, tx_date);

CREATE TABLE IF NOT EXISTS bookkeeping_journals (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id    INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  title          TEXT NOT NULL DEFAULT '',
  period_label   TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'locked', 'rejected')),
  total_debit    INTEGER NOT NULL DEFAULT 0,
  total_credit   INTEGER NOT NULL DEFAULT 0,
  approved_by    TEXT NOT NULL DEFAULT '',
  approved_at    TEXT NOT NULL DEFAULT '',
  rejection_note TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_bk_journals_biz ON bookkeeping_journals(business_id, status);

CREATE TABLE IF NOT EXISTS bookkeeping_journal_lines (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  journal_id   INTEGER NOT NULL REFERENCES bookkeeping_journals(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL DEFAULT '',
  account_name TEXT NOT NULL DEFAULT '',
  description  TEXT NOT NULL DEFAULT '',
  debit        INTEGER NOT NULL DEFAULT 0,
  credit       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_bk_jlines_journal ON bookkeeping_journal_lines(journal_id);

CREATE TABLE IF NOT EXISTS bookkeeping_journal_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  journal_id  INTEGER NOT NULL REFERENCES bookkeeping_journals(id) ON DELETE CASCADE,
  actor       TEXT NOT NULL DEFAULT 'system',
  from_status TEXT NOT NULL DEFAULT '',
  to_status   TEXT NOT NULL DEFAULT '',
  note        TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS bookkeeping_agent_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  tool_name   TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'ok',
  summary     TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_bk_agent_logs_biz ON bookkeeping_agent_logs(business_id, id DESC);

CREATE TABLE IF NOT EXISTS bookkeeping_settings (
  business_id      INTEGER PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  agent_paused     INTEGER NOT NULL DEFAULT 0,
  is_orang_pribadi INTEGER NOT NULL DEFAULT 1,
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
