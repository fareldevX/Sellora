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
  -- Menu hasil kiriman WhatsApp masuk sebagai 'need_review' dulu (kontrol kualitas).
  review_status TEXT NOT NULL DEFAULT 'approved' CHECK (review_status IN ('approved', 'need_review')),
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
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id         INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  platform            TEXT NOT NULL CHECK (platform IN ('instagram', 'facebook')),
  account_handle      TEXT NOT NULL DEFAULT '',
  external_account_id TEXT NOT NULL DEFAULT '',
  token_encrypted     TEXT NOT NULL DEFAULT '',
  token_expires_at    TEXT NOT NULL DEFAULT '',
  status              TEXT NOT NULL DEFAULT 'connected'
                      CHECK (status IN ('connected', 'expired', 'disconnected', 'needs_reauth')),
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (business_id, platform)
);

-- State anti-CSRF OAuth Instagram (sekali pakai, TTL 10 menit).
CREATE TABLE IF NOT EXISTS oauth_states (
  state       TEXT PRIMARY KEY,
  business_id INTEGER NOT NULL,
  user_id     TEXT NOT NULL DEFAULT '',
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Log setiap percobaan kirim ke medsos (attempt_no, kode respons, error, id eksternal).
CREATE TABLE IF NOT EXISTS social_publish_logs (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id               INTEGER NOT NULL REFERENCES content_posts(id) ON DELETE CASCADE,
  business_id           INTEGER NOT NULL DEFAULT 0,
  platform              TEXT NOT NULL DEFAULT '',
  publish_mode          TEXT NOT NULL DEFAULT '',
  attempt_no            INTEGER NOT NULL DEFAULT 1,
  idempotency_key       TEXT NOT NULL DEFAULT '',
  status                TEXT NOT NULL DEFAULT 'failed'
                        CHECK (status IN ('success', 'failed', 'skipped')),
  request_summary       TEXT NOT NULL DEFAULT '',
  response_code         INTEGER NOT NULL DEFAULT 0,
  error_message         TEXT NOT NULL DEFAULT '',
  published_external_id TEXT NOT NULL DEFAULT '',
  created_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_pub_logs_post ON social_publish_logs(post_id, id);
CREATE INDEX IF NOT EXISTS idx_pub_logs_business ON social_publish_logs(business_id, created_at);
-- Idempotency: satu post+jadwal+platform hanya boleh sukses sekali.
CREATE UNIQUE INDEX IF NOT EXISTS idx_pub_logs_idem ON social_publish_logs(idempotency_key)
  WHERE status = 'success' AND idempotency_key != '';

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
                CHECK (status IN ('draft', 'approved', 'scheduled', 'publishing', 'posted', 'failed', 'archived')),
  poster_path   TEXT NOT NULL DEFAULT '',
  rendered_poster_url TEXT NOT NULL DEFAULT '',
  badge_text    TEXT NOT NULL DEFAULT '',
  remote_post_id TEXT NOT NULL DEFAULT '',
  error_message TEXT NOT NULL DEFAULT '',
  attempts      INTEGER NOT NULL DEFAULT 0,
  max_retries   INTEGER NOT NULL DEFAULT 3,
  next_retry_at TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT NOT NULL DEFAULT '',
  locked_at     TEXT NOT NULL DEFAULT '',
  posted_at     TEXT NOT NULL DEFAULT '',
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
  expires_at  TEXT NOT NULL DEFAULT '',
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

-- Tahap 9: WhatsApp approval & quick-upload companion.
CREATE TABLE IF NOT EXISTS whatsapp_links (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id  INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  phone_e164   TEXT NOT NULL UNIQUE,
  status       TEXT NOT NULL DEFAULT 'pending_verify'
               CHECK (status IN ('pending_verify', 'verified', 'disabled')),
  verify_code  TEXT NOT NULL DEFAULT '',
  notify_approval INTEGER NOT NULL DEFAULT 1,
  verified_at  TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_wa_links_business ON whatsapp_links(business_id);

CREATE TABLE IF NOT EXISTS whatsapp_message_logs (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id         INTEGER NOT NULL DEFAULT 0,
  post_id             INTEGER,
  direction           TEXT NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  provider_message_id TEXT NOT NULL DEFAULT '',
  message_type        TEXT NOT NULL DEFAULT 'system'
                      CHECK (message_type IN ('approval_request', 'reply', 'media_menu', 'system')),
  payload_summary     TEXT NOT NULL DEFAULT '',
  status              TEXT NOT NULL DEFAULT 'logged',
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_wa_logs_business ON whatsapp_message_logs(business_id, created_at);
CREATE INDEX IF NOT EXISTS idx_wa_logs_post ON whatsapp_message_logs(post_id);
-- Idempotency: satu provider_message_id hanya diproses sekali.
CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_logs_provider_id
  ON whatsapp_message_logs(provider_message_id)
  WHERE provider_message_id != '';
