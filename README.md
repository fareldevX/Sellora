# Sellora

Asisten konten UMKM dua sisi: **Direktori publik** (tanpa login) untuk UMKM aktif, menu, dan promo tayang, plus **Dashboard admin UMKM** (login pemilik) untuk profil toko, katalog menu, jadwal konten AI, poster hybrid, dan status publikasi.

MVP jalan penuh tanpa API key berbayar dan tanpa Docker: AI, renderer poster, dan publisher punya adapter mock/dry-run yang bisa ditukar lewat env.

## Struktur

```
sellora/
├── docs/                        arsitektur, erd, checklist verifikasi
├── backend/                     Go 1.22 + Fiber v2
│   ├── api/main.go              server HTTP (seed demo otomatis saat DB kosong)
│   ├── cmd/worker/main.go       worker auto-post
│   ├── db/schema.sql, seed.sql  skema (di-embed ke biner) + template bawaan
│   ├── internal/ai              Generator + Mock (schema JSON terstruktur)
│   ├── internal/render          Renderer PNG 1080 (foto produk + overlay teks)
│   ├── internal/social          Publisher + DryRun
│   ├── internal/service         aturan bisnis, auth, validasi, transisi status
│   ├── internal/httpapi         router Fiber (publik + admin)
│   └── .env.example
├── frontend/                    React 19 + Vite 8 + Tailwind CSS v4
│   ├── src/app/public           landing + direktori + halaman toko
│   ├── src/app/dashboard        dashboard admin (6 halaman)
│   ├── src/app/router.js(x)     router mini (pushState), tanpa react-router
│   └── src/lib/api.js           fetch + token bearer
└── data/                        dibuat otomatis: sellora.db, uploads/, posters/
```

## Prasyarat

- Go 1.22 atau lebih baru
- Node.js 20 atau lebih baru (Vite 8)
- npm

## Menjalankan

```bash
# terminal 1 - API
cd backend && cp .env.example .env && go mod tidy && go run ./api

# terminal 2 - worker auto-post
cd backend && go run ./cmd/worker

# terminal 3 - frontend
cd frontend && cp .env.example .env && npm install && npm run dev
```

Buka `http://localhost:5173`.

Saat database masih kosong, API otomatis mengisi seed demo: **Warung Bu Sri** (6 menu + foto placeholder + 7 draf konten, 2 di antaranya sudah `posted`).

- Login dashboard: `/dashboard` → slug `warung-bu-sri`, password `demo123`
- Direktori publik: `/`, `/umkm`, dan `/umkm/warung-bu-sri`

## Halaman

Publik (tanpa login):

- `/` — landing: hero + 2 tombol (Jelajahi UMKM / Daftar-Masuk UMKM), promo terbaru hari ini, kartu UMKM aktif dengan badge jumlah promo
- `/umkm` — direktori dengan pencarian (nama usaha & nama menu), filter kategori + area; hanya usaha `verification_status = 'verified'` dan `is_directory_visible = 1`
- `/umkm/:slug` — profil toko (logo, deskripsi, alamat, jam buka, tombol WhatsApp + medsos), katalog menu lengkap dengan tanda "Habis", galeri promo tayang; meta title/description/Open Graph diisi dinamis
- `/toko/:slug` — alias lama, tetap diarahkan ke halaman detail yang sama
- `GET /umkm/:slug` di backend (port 3000) — HTML kecil berisi meta Open Graph + redirect ke SPA, dipakai crawler WhatsApp/FB yang tidak menjalankan JS

Dashboard UMKM (role `UMKM_OWNER`, token disimpan di `localStorage`):

- `/dashboard` — banner status verifikasi (pending / rejected + alasan / suspended), onboarding checklist, ringkasan: total menu, draft menunggu review, jadwal hari ini, status koneksi medsos, sisa kuota generate AI bulan ini
- `/dashboard/profile` — nama usaha, kategori, area, tone of voice, brand color, logo, slug, toggle tampil di direktori
- `/dashboard/menus` — CRUD menu: nama, harga, deskripsi, foto asli, status tersedia/habis, tombol "Generate Ide dari Menu Ini"
- `/dashboard/calendar` — kalender 7 hari + filter status (termasuk `publishing`), edit hook/caption/jam, regenerate 1 slot, aksi approve/schedule, tombol **Publish Now (Mock/Test)** dan **Retry** untuk post `failed`, info percobaan (`percobaan 1/3 · coba lagi … · id mock-…`)
- `/dashboard/posters` — studio poster (uji cepat): pilih menu → edit headline/sub-headline/badge → pilih template (Minimal Clean 1:1, Bold Promo 4:5, Warm Culinary 4:5) → Render Poster → unduh PNG atau simpan ke jadwal; plus editor render ulang untuk post yang sudah ada
- `/dashboard/accounts` — akun IG/FB + status koneksi (`connected`/`expired`/`disconnected`), status token (`tersimpan`/`kosong`), riwayat 20 publish terakhir (percobaan, kode respons, error, id eksternal), mode publish aktif (`mock`/`meta`)

Panel Super Admin (role `SUPER_ADMIN`, semua route `/admin/*` dan API `/api/v1/super/*` menolak role lain dengan 403). `/admin/umkm` pakai drawer tinjau (profil, alamat, kontak, logo, contoh menu + foto) berisi tombol Setujui / Tolak (alasan wajib) / Suspend-Aktifkan:

- `/admin` — ringkasan platform: total UMKM (pending, verified, rejected, suspended), total menu, konten dibuat/tayang bulan ini, **antrean auto-post** (jatuh tempo, scheduled, publishing, gagal 24 jam, tayang 24 jam) + tombol "Jalankan antrean sekarang", 10 audit log terakhir
- `/admin/umkm` — daftar pendaftar dengan filter status + pencarian; detail profil/alamat/kontak/sampel menu; aksi Setujui (Verify), Tolak (wajib alasan), Suspend, Aktifkan Kembali
- `/admin/moderation` — postingan `POSTED` terbaru + tombol Hide from Directory
- `/admin/ai` — AI Settings & API Key Manager: Providers & Models, API Key Vault (tambah/test/toggle/reset cooldown/hapus key ber-mask), Routing & Limits (model & temperature per task type, toggle `AI_MODE`, kuota bulanan UMKM)

## RBAC & verifikasi UMKM

Tiga tingkatan akses:

- `PUBLIC` — tanpa login, hanya melihat usaha `VERIFIED` + `is_directory_visible`
- `UMKM_OWNER` — mengelola usaha, menu, dan konten miliknya sendiri; pendaftar baru berstatus `PENDING` (boleh isi profil & menu, tapi belum tampil publik dan fitur generate konten/auto-post terkunci sampai `VERIFIED`)
- `SUPER_ADMIN` — verifikasi pendaftar, moderasi konten, pantau statistik

Status verifikasi di tabel `businesses`: `verification_status` (`pending|verified|rejected|suspended`), `verified_at`, `verified_by`, `rejection_reason`, `is_directory_visible`. Jika `REJECTED`, dashboard pemilik menampilkan alasan + tombol "Perbaiki & Ajukan Ulang" (`POST /api/v1/admin/profile/resubmit` → kembali `pending`). Semua aksi admin tercatat di tabel `admin_audit_logs` (`admin_id` = username platform admin, `actor`, `action`, `target_type`, `target_id`, `target_name`, `note`, `created_at`).

Akun hasil seed (mode lokal): pemilik contoh `warung-bu-sri` (verified) dan `kedai-kopi-pelangi` (pending, 2 menu berfoto) — keduanya `/ demo123`; Super Admin username `admin` / `admin123` (dibuat idempoten oleh `EnsureSuperAdmin` di `service/auth.go`; ganti password sebelum dipakai publik).

## Alur konten

```
draft ──approve──▶ approved ──schedule──▶ scheduled ──worker claim──▶ publishing ──▶ posted
                                               ▲                            └─ gagal & percobaan < max_retries ─▶ scheduled (backoff)
                                               └── Retry (manual) ── failed ◀── gagal permanen (percobaan = max_retries)
  └─ reject ─▶ archived          (Publish Now dari approved/scheduled/failed → langsung ke publishing)
```

Validasi sebelum approve/schedule/publish: caption wajib, jam `HH:MM`, dan minimal 1 gambar (poster hasil render atau foto produk).

Saat `posted` (atau `show_on_directory` aktif) dan belum disembunyikan admin (`hidden_from_directory = 0`), konten muncul di direktori publik dan halaman toko.

## API

Publik:

- `GET /api/v1/templates`
- `GET /api/v1/public/businesses?q=&category=&city=` — usaha dengan `show_on_directory`, tiap kartu bawa `promo_count` dan `cover_url`; `q` juga mencocokkan nama menu
- `GET /api/v1/public/filters` — daftar `categories` dan `cities` yang tersedia di direktori
- `GET /api/v1/public/businesses/:slug` — profil + semua menu (flag `available`) + promo tayang + `accounts` medsos
- `GET /api/v1/public/feed?limit=12` — promo tayang lintas UMKM
- `POST /api/v1/whatsapp/webhook` — inbound WhatsApp: `{from, message, message_id?, media_url?, media_base64?, media_mime?}`; idempoten per `provider_message_id` (tanpa `message_id` → kunci turunan nomor+isi+menit); balasan `1`/`SETUJU`, `2`/`REGEN`, `3`/`TUNDA` untuk konten siap tinjau, atau foto+teks → menu draf `need_review`

Auth:

- `POST /api/v1/auth/login` — body `{"slug","password"}` → `{"token","role","name","business"}` (`slug` berisi username untuk Super Admin)
- `POST /api/v1/auth/register` — body `{"name","slug","password"}` → usaha baru `pending` + sesi `UMKM_OWNER`
- `GET /api/v1/auth/me` — role + data usaha pemilik
- `POST /api/v1/auth/logout`

Admin UMKM (role `UMKM_OWNER`, header `Authorization: Bearer <token>`):

- `GET /api/v1/admin/overview`
- `GET|PUT /api/v1/admin/profile`
- `GET|POST /api/v1/admin/products`, `PUT|DELETE /api/v1/admin/products/:id`
- `POST /api/v1/admin/products/:id/ideas` — buat 1 draf dari menu
- `POST /api/v1/admin/products/import` — body `{"csv":"nama,harga,deskripsi\n..."}`
- `POST /api/v1/admin/ocr/menu` — multipart `file`, mock OCR (`source: "mock"`)
- `POST /api/v1/admin/schedule` — body `{"days":7,"platform":"instagram","template_code"}` → kalender + poster (1 panggilan LLM = 1 kuota)
- `POST /api/v1/admin/posters/preview` — body `{"product_id","template_code","badge","headline","subheadline"}` → `{url, path}` poster uji coba (tidak menyimpan post)
- `POST /api/v1/admin/posts` — simpan poster studio sebagai draf di jadwal (`product_id`, `template_code`, `badge_text`, `hook`, `subheadline`, `caption`, `post_time`)
- `GET /api/v1/admin/posts?status=`, `GET /api/v1/admin/posts/:id`, `GET /api/v1/admin/posts/:id/logs`
- `PUT /api/v1/admin/posts/:id` — edit hook/caption/hashtags/jam/teks poster/`show_on_directory`
- `POST /api/v1/admin/posts/:id/approve|schedule|publish|reject|regenerate|render`
- `POST /api/v1/admin/posts/:id/retry` — post `failed` → `scheduled` (percobaan di-reset 0, worker ambil di tick berikut)
- `GET /api/v1/admin/posts/:id/publish-logs`, `GET /api/v1/admin/publish-logs?limit=` — riwayat `social_publish_logs` (tanpa token)
- `GET|POST /api/v1/admin/social-accounts`, `DELETE /api/v1/admin/social-accounts/:id`
- `POST /api/v1/admin/uploads` — multipart `file`
- `GET /umkm/:slug` (di luar `/api/v1`, port API) — HTML Open Graph + redirect ke halaman SPA
- `POST /api/v1/admin/profile/resubmit` — ajukan ulang verifikasi setelah ditolak
- `GET /api/v1/admin/whatsapp` — link WA usaha + `profile_phone` (nomor Profil Usaha, ternormalisasi) + `synced` + `mode` (`mock`/`live`) + `rate_limit_per_hour`
- `POST /api/v1/admin/whatsapp/link` — minta kode verifikasi ke nomor Profil Usaha (tanpa body; `phone` diabaikan; 400 kalau profil belum punya nomor)
- `POST /api/v1/admin/whatsapp/verify` `{code}` — verifikasi nomor
- `PUT /api/v1/admin/whatsapp/notify` `{enabled}` — toggle notifikasi approval; `DELETE /api/v1/admin/whatsapp/link` — putuskan nomor
- `POST /api/v1/admin/whatsapp/notify` — kirim ringkasan konten siap tinjau ke nomor terverifikasi
- `GET /api/v1/admin/whatsapp/logs?limit=` — riwayat `whatsapp_message_logs`

Super Admin (role `SUPER_ADMIN`, prefix `/api/v1/super`):

- `GET /api/v1/super/overview` — statistik platform
- `GET /api/v1/super/businesses?status=&q=` — daftar UMKM + `menu_count`/`post_count`
- `GET /api/v1/super/businesses/:id` — profil + produk + 6 post terbaru
- `POST /api/v1/super/businesses/:id/verify|reject|suspend|activate` — body `{reason}`/`{note}`
- `GET /api/v1/super/posts?limit=` — konten `POSTED` untuk moderasi
- `POST /api/v1/super/posts/:id/hide` — sembunyikan dari direktori (`hidden_from_directory = 1`)
- `GET /api/v1/super/audit-logs?limit=` — riwayat `admin_audit_logs`
- `GET /api/v1/super/ai/overview` — provider, key (ber-mask `••••last4`, tanpa ciphertext), routing, settings
- `PUT /api/v1/super/ai/providers/:id` — `{name, base_url, default_model, is_enabled, priority, timeout_ms}`
- `POST /api/v1/super/ai/keys` — `{provider_id, label, secret}` → disimpan terenkripsi AES-256-GCM (`AI_VAULT_SECRET` / file `data/.ai_vault_secret`)
- `POST /api/v1/super/ai/keys/:id/test|toggle|reset-cooldown`, `DELETE /api/v1/super/ai/keys/:id`
- `GET /api/v1/super/publish/queue` — `{due, scheduled, publishing, failed_24h, posted_24h}`
- `POST /api/v1/super/publish/run-due?limit=` — jalankan worker satu putaran manual (uji lokal tanpa nunggu cron)
- `GET /api/v1/super/publish/logs?limit=` — log publish semua UMKM
- `PUT /api/v1/super/ai/routing` — `{task_type, primary_provider_id, fallback_provider_id, model, temperature, max_tokens, is_active}`
- `PUT /api/v1/super/ai/settings` — `{ai_mode: "live"|"mock", monthly_quota}` (override `.env`)

Halaman `/admin/ai` (tab Providers & Models, API Key Vault, Routing & Limits) mengatur semuanya. `AiGatewayService` membaca konfigurasi DB (cache 45 detik, di-invalidate saat admin menyimpan): key `ACTIVE` di provider utama → 429/5xx/timeout → key di-`COOLDOWN` (5 menit x 2^error) lalu coba key lain → provider fallback → mock bila `ALLOW_MOCK_FALLBACK=true`. Semua perubahan tercatat di `admin_audit_logs` tanpa nilai secret.

Semua perpindahan status konten tercatat di `approval_logs`; aksi admin di `admin_audit_logs`.

## Auto-post scheduler & social publisher

Alur: `draft → approved → scheduled → publishing → posted` (gagal → `failed` → `retry` → `scheduled`). Tabel `content_posts` menyimpan `attempts`, `max_retries`, `next_retry_at`, `idempotency_key`, `locked_at`, `posted_at`; `social_accounts` menyimpan `account_handle`, `external_account_id`, `token_encrypted` (AES-256-GCM via `AI_VAULT_SECRET`/`~/.hermes/secrets/sellora_ai_vault_secret`), `token_expires_at`, `status` (`connected|expired|disconnected`); `social_publish_logs` mencatat tiap percobaan (`attempt_no`, `status`, `request_summary`, `response_code`, `error_message`, `published_external_id`).

- **Adapter** (`internal/social`): `PUBLISH_MODE=mock` (default) → `MockPublisherAdapter` (validasi caption + gambar, latensi `PUBLISH_MOCK_LATENCY_MS`, `FORCE_FAIL_RATE` untuk uji retry, id `mock-<platform>-<post>-<acak>`); `PUBLISH_MODE=meta` → `MetaGraphPublisherAdapter` (IG `/media` → `/media_publish`, FB `/photos`; token kosong/kedaluwarsa/`external_account_id` kosong → error 401/400 terkontrol, tanpa crash).
- **Worker** (`cmd/worker`): tiap `QUEUE_POLL_SECONDS` memanggil `PublishDue` — ambil `scheduled` yang `scheduled_at <= now()`, `next_retry_at` kosong/lewat, usaha `verified`; klaim atomik `UPDATE … WHERE status='scheduled'` (rows=1) → `publishing` supaya dua worker tidak dobel; `publishing` yang lock-nya > 5 menit dipulihkan ke `scheduled`.
- **Idempotency**: key `post-<id>-<scheduled_at>-<platform>`; kalau `social_publish_logs` sudah ada `success` untuk key itu → tidak dikirim ulang (log `skipped`, post ditandai `posted` dengan id lama). Unique index parsial di DB menjaga satu success per key.
- **Retry**: gagal → `attempts++`, `next_retry_at = now + PUBLISH_RETRY_BASE_SECONDS × 2^(attempts-1)` (maks 1 jam); `attempts >= max_retries` → `failed` permanen + `error_message`; `Retry` manual mengembalikan ke `scheduled` dengan `attempts = 0`.
- **Uji lokal**: `PUBLISH_MODE=mock PUBLISH_RETRY_BASE_SECONDS=1 go run ./cmd/worker` lalu approve + schedule post ke waktu lewat; atau tanpa worker: `POST /api/v1/super/publish/run-due` (admin). Simulasi gagal: `FORCE_FAIL_RATE=1`. Mode Meta butuh `PUBLIC_BASE_URL` yang bisa diakses internet (IG fetch gambar dari URL).

## Environment backend

- `HOST`, `PORT`, `CORS_ORIGINS`, `PUBLIC_BASE_URL`
- `DATA_DIR`, `DB_PATH` — folder data runtime dan berkas SQLite
- `QUEUE_POLL_SECONDS` — interval polling worker
- `AI_MODE` (`mock` | `live`), `AI_MONTHLY_QUOTA` (default 30 generate/UMKM/bulan) — bisa dioverride dari panel `/admin/ai`
- `AI_VAULT_SECRET` — secret enkripsi API key AI + token medsos (AES-256-GCM); kosong = file acak `~/.hermes/secrets/sellora_ai_vault_secret` (file lama di `data/.ai_vault_secret` dipindahkan otomatis). Rotasi: `go run ./cmd/vault-reencrypt -db ../data/sellora.db -old <lama> -new <baru>` lalu set `AI_VAULT_SECRET=<baru>` dan restart; ganti juga API key di `/admin/ai`
- `ALLOW_MOCK_FALLBACK` (default `true`) — kalau semua provider AI gagal, turun ke mock terstruktur
- `LLM_PROVIDER` (`mock` | `gemini` | `openai` | `openrouter`), `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` — `AI_MODE=live` + key terisi = panggil LLM asli (structured output JSON + validasi + retry 3x); key kosong / mode `mock` = otomatis fallback ke mock
- `PUBLISH_MODE` (`mock` | `meta`, default `mock`), `PUBLISH_MOCK_LATENCY_MS` (150), `FORCE_FAIL_RATE` (0..1, khusus mock), `PUBLISH_MAX_RETRIES` (3), `PUBLISH_RETRY_BASE_SECONDS` (60), `META_GRAPH_VERSION` (`v21.0`)
- `APP_ENV` (`dev` | `prod`, default `dev`) — di luar `dev`: `WA_MODE=mock` dipaksa `live` dan `CORS_ORIGINS="*"` diabaikan
- `WA_APP_SECRET` — app secret Meta; wajib saat `WA_MODE=live`: webhook menolak (401) tanpa `X-Hub-Signature-256` yang cocok (HMAC-SHA256 raw body)
- `WA_RATE_LIMIT_PER_HOUR` (20) outbound per UMKM; OTP maks 3/jam per UMKM; inbound webhook maks 30/menit per nomor + 60/menit per IP
- Auth: password bcrypt (rehash otomatis dari hash lama saat login), sesi kedaluwarsa 7 hari (`sessions.expires_at`, di-prune worker), login maks 10 percobaan gagal/5 menit per IP+slug
- Static: `/media` hanya `uploads/`, `/posters` hanya `posters/`; path berisi segmen dotfile ditolak 404; `DATA_DIR` (DB, secret) tidak pernah tersaji
- `MEDIA_PROVIDER` (`mock`), `SOCIAL_DRIVER` (`dry-run`, alias lama → `PUBLISH_MODE=mock`), `AUTO_POST_DRY_RUN`
- `META_*`, `IG_ACCESS_TOKEN`, `FB_PAGE_ACCESS_TOKEN`, `FB_PAGE_ID` — disiapkan untuk fase integrasi Meta

## Frontend

- `npm run dev` — Vite dev server di `http://localhost:5173`
- `npm run build` — build produksi ke `dist/`
- `npm run preview` — pratinjau hasil build
- `npm run lint` — ESLint

Tailwind v4 lewat plugin Vite (`@tailwindcss/vite`), tanpa `tailwind.config.js`. Base URL API diatur lewat `VITE_API_URL`.

## Service layer

`backend/internal/service` memisahkan controller (`httpapi`) dari layanan yang bisa ditukar:

- `ContentGeneratorService` = `ai.Generator` (mock / OpenAI / Gemini)
- `PosterRendererService` = `render.Renderer` (PNG lokal, `golang.org/x/image`)
- `SocialPublisherService` = `social.Publisher` (dry-run / Meta)

## Bagian yang masih mock

- LLM: `AI_MODE=mock` (atau `LLM_API_KEY` kosong) memakai template rotasi lokal; `AI_MODE=live` + key = panggil Gemini/OpenAI/OpenRouter dengan structured output JSON (validasi + retry 3x). Kuota bulanan per UMKM dicatat di `ai_usage_logs` (`AI_MONTHLY_QUOTA`, default 30), habis → HTTP 429
- Poster: teks overlay di 3 template (Minimal Clean 1:1, Bold Promo 4:5, Warm Culinary 4:5); posisi teks belum bisa di-drag manual
- OCR menu: mock, belum LLM vision
- Publisher: dry-run, `remote_post_id` = `dryrun-<id>`, belum panggil Meta Graph API
- WhatsApp companion (Tahap 9): `WA_MODE=mock` default — pesan tidak terkirim ke nomor asli, `provider_message_id` palsu (`mock-wa-...`), kode OTP tampil di layar; `WA_MODE=live` butuh `WA_PHONE_ID` + `WA_TOKEN` (Cloud API). Rate limit `WA_RATE_PER_HOUR` (default 20) per UMKM per jam. Menu kiriman WA masuk `need_review` dan tidak tampil di direktori publik sampai disetujui di `/dashboard/menus`. Nomor WA = `businesses.whatsapp` (Profil Usaha, dinormalisasi ke `628xx` oleh `normalizePhoneE164`); ubah nomor di profil → link WA reset ke `pending_verify` + audit `wa_link_sync`, nomor lama ditolak webhook
- Login: token sesi sederhana di tabel `sessions`, password `sha256$salt$hex` (ganti argon2/bcrypt sebelum produksi)

Cara uji end-to-end: `docs/checklist-verifikasi.md`.
