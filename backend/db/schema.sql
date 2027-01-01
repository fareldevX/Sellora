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
                      CHECK (status IN ('connected', 'expired', 'disconnected')),
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (business_id, platform)
);

-- Log setiap percobaan kirim ke medsos (attempt_no, kode respons, error, id eksternal).
CREATE TABLE IF NOT EXISTS social_publish_logs (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id               INTEGER NOT NULL REFERENCES content_posts(id) ON DELETE CASCADE,
  business_id           INTEGER NOT NULL DEFAULT 0,
  platform              TEXT NOT NULL DEFAULT '',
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

-- Pembukuan tahap 1. Semua relasi sumber dan akun dibatasi ke usaha yang sama.
CREATE TABLE IF NOT EXISTS accounting_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('asset','liability','equity','revenue','expense')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  UNIQUE (business_id, code),
  UNIQUE (business_id, id)
);
CREATE TABLE IF NOT EXISTS accounting_periods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  UNIQUE (business_id, month)
);
CREATE TABLE IF NOT EXISTS bookkeeping_settings (
  business_id INTEGER PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  paused INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0,1))
);
CREATE TABLE IF NOT EXISTS financial_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  request_key TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL,
  tx_date TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  evidence TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('pending','recorded','rejected')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  UNIQUE (business_id, request_key),
  UNIQUE (business_id, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_financial_reference ON financial_transactions(business_id, reference) WHERE reference != '';
CREATE TABLE IF NOT EXISTS journal_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  transaction_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','locked','rejected')),
  decided_by TEXT NOT NULL DEFAULT '',
  decided_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  FOREIGN KEY (business_id, transaction_id) REFERENCES financial_transactions(business_id,id),
  UNIQUE (business_id, transaction_id),
  UNIQUE (business_id, id)
);
CREATE TABLE IF NOT EXISTS journal_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL,
  journal_id INTEGER NOT NULL,
  account_id INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  debit INTEGER NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit INTEGER NOT NULL DEFAULT 0 CHECK (credit >= 0),
  CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)),
  FOREIGN KEY (business_id, journal_id) REFERENCES journal_entries(business_id,id) ON DELETE CASCADE,
  FOREIGN KEY (business_id, account_id) REFERENCES accounting_accounts(business_id,id)
);
CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_lines(business_id,journal_id);
CREATE TABLE IF NOT EXISTS accounting_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL,
  journal_id INTEGER NOT NULL,
  actor TEXT NOT NULL,
  from_status TEXT NOT NULL DEFAULT '',
  to_status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  FOREIGN KEY (business_id, journal_id) REFERENCES journal_entries(business_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS journal_reversals (
  business_id INTEGER NOT NULL,
  original_id INTEGER NOT NULL,
  reversal_id INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  PRIMARY KEY (business_id, reversal_id),
  FOREIGN KEY (business_id, original_id) REFERENCES journal_entries(business_id,id),
  FOREIGN KEY (business_id, reversal_id) REFERENCES journal_entries(business_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_active_reversal ON journal_reversals(business_id,original_id) WHERE active=1;
CREATE TRIGGER IF NOT EXISTS journal_final_immutable BEFORE UPDATE ON journal_entries
WHEN OLD.status != 'draft'
BEGIN SELECT RAISE(ABORT, 'jurnal final tidak dapat diubah'); END;
CREATE TRIGGER IF NOT EXISTS journal_lock_balanced BEFORE UPDATE OF status ON journal_entries
WHEN NEW.status = 'locked' AND (
  (SELECT count(*) FROM journal_lines WHERE business_id=NEW.business_id AND journal_id=NEW.id) < 2 OR
  (SELECT coalesce(sum(debit),0) FROM journal_lines WHERE business_id=NEW.business_id AND journal_id=NEW.id) !=
  (SELECT coalesce(sum(credit),0) FROM journal_lines WHERE business_id=NEW.business_id AND journal_id=NEW.id))
BEGIN SELECT RAISE(ABORT, 'jurnal harus seimbang'); END;
CREATE TRIGGER IF NOT EXISTS journal_line_insert_draft BEFORE INSERT ON journal_lines
WHEN (SELECT status FROM journal_entries WHERE business_id=NEW.business_id AND id=NEW.journal_id) != 'draft'
BEGIN SELECT RAISE(ABORT, 'jurnal final tidak dapat diubah'); END;
CREATE TRIGGER IF NOT EXISTS journal_line_update_draft BEFORE UPDATE ON journal_lines
WHEN (SELECT status FROM journal_entries WHERE business_id=OLD.business_id AND id=OLD.journal_id) != 'draft'
BEGIN SELECT RAISE(ABORT, 'jurnal final tidak dapat diubah'); END;
CREATE TRIGGER IF NOT EXISTS journal_line_delete_draft BEFORE DELETE ON journal_lines
WHEN (SELECT status FROM journal_entries WHERE business_id=OLD.business_id AND id=OLD.journal_id) != 'draft'
BEGIN SELECT RAISE(ABORT, 'jurnal final tidak dapat diubah'); END;

-- Tahap 2. Identitas sumber disimpan agar impor ulang tidak membuat transaksi baru.
CREATE TABLE IF NOT EXISTS bank_mutations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  source_key TEXT NOT NULL,
  tx_date TEXT NOT NULL,
  description TEXT NOT NULL,
  reference TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  direction TEXT NOT NULL CHECK (direction IN ('in','out')),
  channel TEXT NOT NULL,
  UNIQUE (business_id,source_key),
  UNIQUE (business_id,id)
);
CREATE TABLE IF NOT EXISTS sales_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  source_key TEXT NOT NULL,
  tx_date TEXT NOT NULL,
  reference TEXT NOT NULL,
  item_name TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  amount INTEGER NOT NULL CHECK (amount > 0),
  fee INTEGER NOT NULL CHECK (fee >= 0 AND fee < amount),
  channel TEXT NOT NULL,
  UNIQUE (business_id,source_key),
  UNIQUE (business_id,id)
);
CREATE TABLE IF NOT EXISTS reconciliation_matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL,
  mutation_id INTEGER NOT NULL,
  journal_id INTEGER NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('automatic','manual')),
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  FOREIGN KEY (business_id,mutation_id) REFERENCES bank_mutations(business_id,id),
  FOREIGN KEY (business_id,journal_id) REFERENCES journal_entries(business_id,id),
  UNIQUE (business_id,mutation_id),
  UNIQUE (business_id,journal_id),
  UNIQUE (business_id,id)
);
CREATE TABLE IF NOT EXISTS reconciliation_sales (
  business_id INTEGER NOT NULL,
  match_id INTEGER NOT NULL,
  sale_id INTEGER NOT NULL,
  FOREIGN KEY (business_id,match_id) REFERENCES reconciliation_matches(business_id,id),
  FOREIGN KEY (business_id,sale_id) REFERENCES sales_records(business_id,id),
  PRIMARY KEY (business_id,sale_id)
);
CREATE INDEX IF NOT EXISTS idx_recon_sales_match ON reconciliation_sales(business_id,match_id);
CREATE TABLE IF NOT EXISTS reconciliation_journals (
  business_id INTEGER NOT NULL,
  match_id INTEGER NOT NULL,
  journal_id INTEGER NOT NULL,
  PRIMARY KEY (business_id,journal_id),
  FOREIGN KEY (business_id,match_id) REFERENCES reconciliation_matches(business_id,id),
  FOREIGN KEY (business_id,journal_id) REFERENCES journal_entries(business_id,id)
);

-- Konfigurasi laporan terpisah menjaga kompatibilitas database lama.
CREATE TABLE IF NOT EXISTS accounting_report_settings (
  business_id INTEGER PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  individual_taxpayer INTEGER NOT NULL DEFAULT 1 CHECK (individual_taxpayer IN (0,1)),
  cash_configured INTEGER NOT NULL DEFAULT 0 CHECK (cash_configured IN (0,1))
);
CREATE TABLE IF NOT EXISTS accounting_cash_accounts (
  business_id INTEGER NOT NULL,
  account_id INTEGER NOT NULL,
  PRIMARY KEY (business_id,account_id),
  FOREIGN KEY (business_id,account_id) REFERENCES accounting_accounts(business_id,id)
);
CREATE INDEX IF NOT EXISTS idx_journal_report_date ON journal_entries(business_id,status,entry_date);

CREATE TABLE IF NOT EXISTS bookkeeping_agent_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('running','done','error')),
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  UNIQUE(business_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_one_run ON bookkeeping_agent_runs(business_id) WHERE status='running';
CREATE TABLE IF NOT EXISTS bookkeeping_agent_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL,
  run_id INTEGER NOT NULL,
  step TEXT NOT NULL,
  status TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  FOREIGN KEY(business_id,run_id) REFERENCES bookkeeping_agent_runs(business_id,id)
);
CREATE TABLE IF NOT EXISTS bookkeeping_agent_proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL,
  mutation_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT '',
  debit_id INTEGER,
  credit_id INTEGER,
  reason TEXT NOT NULL,
  method TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('proposed','review','drafted')),
  journal_id INTEGER,
  UNIQUE(business_id,mutation_id),
  FOREIGN KEY(business_id,mutation_id) REFERENCES bank_mutations(business_id,id),
  FOREIGN KEY(business_id,debit_id) REFERENCES accounting_accounts(business_id,id),
  FOREIGN KEY(business_id,credit_id) REFERENCES accounting_accounts(business_id,id),
  FOREIGN KEY(business_id,journal_id) REFERENCES journal_entries(business_id,id)
);
CREATE TABLE IF NOT EXISTS bookkeeping_promotion_requests (
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  request_day TEXT NOT NULL,
  post_id INTEGER REFERENCES content_posts(id),
  ready INTEGER NOT NULL DEFAULT 0 CHECK(ready IN (0,1)),
  PRIMARY KEY(business_id,product_id,request_day)
);

-- Tahap 5. Sumber subbuku dan posting dipisahkan. Hanya jurnal terkunci yang memposting.
CREATE TABLE IF NOT EXISTS subledger_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  name TEXT NOT NULL,
  UNIQUE(business_id,name), UNIQUE(business_id,id)
);
CREATE TABLE IF NOT EXISTS subledger_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL,
  journal_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  root_id INTEGER,
  reverse_id INTEGER,
  item_id INTEGER,
  quantity INTEGER NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL,
  cost INTEGER NOT NULL DEFAULT 0,
  ar_delta INTEGER NOT NULL DEFAULT 0,
  ap_delta INTEGER NOT NULL DEFAULT 0,
  stock_delta INTEGER NOT NULL DEFAULT 0,
  value_delta INTEGER NOT NULL DEFAULT 0,
  return_delta INTEGER NOT NULL DEFAULT 0,
  party TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL,
  UNIQUE(business_id,id), UNIQUE(business_id,journal_id),
  FOREIGN KEY(business_id,journal_id) REFERENCES journal_entries(business_id,id),
  FOREIGN KEY(business_id,root_id) REFERENCES subledger_events(business_id,id),
  FOREIGN KEY(business_id,reverse_id) REFERENCES subledger_events(business_id,id),
  FOREIGN KEY(business_id,item_id) REFERENCES subledger_items(business_id,id)
);
CREATE TABLE IF NOT EXISTS subledger_postings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL,
  event_id INTEGER NOT NULL,
  UNIQUE(business_id,event_id),
  FOREIGN KEY(business_id,event_id) REFERENCES subledger_events(business_id,id)
);
CREATE TABLE IF NOT EXISTS accounting_period_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  month TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('close','reopen')),
  actor TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE TABLE IF NOT EXISTS tax_profiles (
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  year INTEGER NOT NULL,
  taxpayer TEXT NOT NULL,
  prior_gross INTEGER NOT NULL,
  eligible INTEGER NOT NULL CHECK(eligible IN (0,1)),
  review_note TEXT NOT NULL,
  actor TEXT NOT NULL,
  PRIMARY KEY(business_id,year)
);
CREATE TABLE IF NOT EXISTS tax_monthly_gross (
  business_id INTEGER NOT NULL,
  year INTEGER NOT NULL,
  month INTEGER NOT NULL CHECK(month BETWEEN 1 AND 12),
  gross INTEGER NOT NULL CHECK(gross >= 0),
  actor TEXT NOT NULL,
  PRIMARY KEY(business_id,year,month),
  FOREIGN KEY(business_id,year) REFERENCES tax_profiles(business_id,year)
);
CREATE TABLE IF NOT EXISTS tax_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  year INTEGER NOT NULL,
  actor TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
