# Checklist verifikasi

> Urutan ini sudah dijalankan dan lolos di mesin Windows (Go 1.24.6, Node 25). Tanpa Docker, tanpa Redis, tanpa API key.

## 1. Backend

```bash
cd backend
cp .env.example .env
go mod tidy
go run ./api
```

Kalau `data/` masih kosong, API mengisi seed demo otomatis: Warung Bu Sri, 6 menu berfoto, 7 draf konten, 2 sudah `posted`.

```bash
curl -s http://localhost:3000/health
curl -s http://localhost:3000/ready
curl -s http://localhost:3000/api/v1/public/businesses
curl -s http://localhost:3000/api/v1/public/businesses/warung-bu-sri
```

Harapan: `{"status":"ok"}`, `{"status":"ready"}`, direktori berisi 1 UMKM, halaman toko berisi 6 menu + 2 promo.

## 2. Login admin

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"slug":"warung-bu-sri","password":"demo123"}' \
  | python -c "import json,sys;print(json.load(sys.stdin)['data']['token'])")
AUTH="Authorization: Bearer $TOKEN"
curl -s -H "$AUTH" http://localhost:3000/api/v1/admin/overview
```

Harapan: overview berisi `total_menus: 6`, `draft_count: 5`, `posted_count: 2`, `social_driver: "dry-run"`.

## 3. State machine lewat API

```bash
# validasi: caption kosong harus ditolak saat approve (HTTP 400)
curl -s -H "$AUTH" -H 'Content-Type: application/json' -X PUT \
  http://localhost:3000/api/v1/admin/posts/4 -d '{"caption":"  "}'
curl -s -H "$AUTH" -H 'Content-Type: application/json' -X POST \
  http://localhost:3000/api/v1/admin/posts/4/approve -d '{}'

# approve -> schedule -> publish now (mock)
curl -s -H "$AUTH" -H 'Content-Type: application/json' -X POST \
  http://localhost:3000/api/v1/admin/posts/3/approve -d '{}'
curl -s -H "$AUTH" -H 'Content-Type: application/json' -X POST \
  http://localhost:3000/api/v1/admin/posts/3/schedule -d '{}'
curl -s -H "$AUTH" -H 'Content-Type: application/json' -X POST \
  http://localhost:3000/api/v1/admin/posts/3/publish -d '{}'
```

Harapan: post 4 balas `caption wajib diisi`; post 3 berakhir `posted` dengan `remote_post_id: "dryrun-3"` dan langsung muncul di `/api/v1/public/feed`.

## 4. Menu, poster, akun

```bash
# generate ide dari menu
curl -s -H "$AUTH" -X POST http://localhost:3000/api/v1/admin/products/1/ideas

# render ulang poster dengan template lain
curl -s -H "$AUTH" -H 'Content-Type: application/json' -X POST \
  http://localhost:3000/api/v1/admin/posts/4/render \
  -d '{"template_code":"menu-card","badge":"PROMO SPESIAL","headline":"Nasi Jamblang Rp15.000"}'

# regenerate 1 slot
curl -s -H "$AUTH" -H 'Content-Type: application/json' -X POST \
  http://localhost:3000/api/v1/admin/posts/4/regenerate -d '{}'

# arsipkan
curl -s -H "$AUTH" -H 'Content-Type: application/json' -X POST \
  http://localhost:3000/api/v1/admin/posts/5/reject -d '{"note":"tidak jadi"}'

# akun medsos (mock)
curl -s -H "$AUTH" -H 'Content-Type: application/json' -X POST \
  http://localhost:3000/api/v1/admin/social-accounts \
  -d '{"platform":"instagram","account_name":"@warungbusri","external_id":"178414000","access_token":"tok-mock"}'
```

Harapan: `regenerate` mengganti hook/caption dan menulis ulang poster; `reject` → `archived`; akun tersimpan dengan `status: active`, `token_status: tersimpan`.

## 5. UI

1. `http://localhost:5173` — direktori publik tampil, tanpa overflow horizontal di lebar 390px.
2. `http://localhost:5173/dashboard` — login `warung-bu-sri` / `demo123`.
3. Ringkasan menampilkan 4 kartu angka + daftar akun medsos.
4. Menu: tambah/edit/hapus, toggle tersedia-habis, unggah foto, tombol "Generate Ide dari Menu Ini".
5. Kalender: filter status, Edit, Regenerate Caption, Approve, Schedule, Publish Now (Mock), Reject/Archive; klik poster membuka detail 80vh.
6. Poster: pilih konten → ganti template/badge/teks → Render ulang poster.
7. Profil: ubah tone/brand color/logo/toggle direktori, lalu cek `/toko/warung-bu-sri`.

## 6. Worker

```bash
cd backend && go run ./cmd/worker
```

Post `scheduled` yang `scheduled_at` sudah lewat akan diproses ke `posted` (dry-run) atau `failed` bila driver tidak dikenal.

## 7. Sisi publik (tanpa login)

Buka `http://localhost:5173` di lebar HP (390px).

1. `/` — hero dengan 2 tombol ("Jelajahi UMKM", "Daftar / Masuk UMKM"), bagian "Promo terbaru hari ini", kartu UMKM dengan badge jumlah promo + foto.
2. `/umkm` — ketik `jamblang` di kolom cari: Warung Bu Sri tetap muncul (cocok nama menu). Ketik `zzzz`: muncul empty state + tombol "Hapus semua filter". Filter kategori/area diambil dari `GET /api/v1/public/filters`.
3. `/umkm/warung-bu-sri` — logo/initial, alamat, jam buka, tombol WhatsApp + Instagram, katalog 6 menu, galeri promo. Cek `document.title` dan `meta[name=description]` / `og:image` terisi.
4. Meta untuk crawler: `curl -s http://localhost:3000/umkm/warung-bu-sri` → HTML berisi `og:title`, `og:description`, `og:image` (poster promo terbaru) dan redirect ke `http://localhost:5173/umkm/warung-bu-sri`. Slug tidak ada → 302 ke `/umkm`.

### Uji sinkronisasi dashboard → publik

1. Login dashboard, ubah harga menu atau matikan toggle "Tersedia": refresh `/umkm/warung-bu-sri` → harga baru tampil, menu habis muncul dengan label "Habis" di urutan bawah.
2. Matikan "Tampil di Direktori Publik" di `/dashboard/profile`: `/umkm` jadi kosong dan `/umkm/warung-bu-sri` balas 404. Nyalakan lagi → toko muncul kembali.
3. Approve → Schedule → Publish Now (Mock) satu draf di `/dashboard/calendar`: kartu promo baru langsung muncul di `/` (Promo terbaru) dan di galeri `/umkm/warung-bu-sri`.

## 8. RBAC & Panel Super Admin

1. Login `/admin` dengan username `admin` / `admin123` → diarahkan ke Ringkasan platform: kartu total UMKM (pending/verified/rejected/suspended), total menu, konten bulan ini, audit log.
2. Daftar UMKM baru di `/dashboard` (tombol "Belum punya akun? Daftar"): setelah submit muncul banner "Akun Anda sedang ditinjau Admin" + onboarding checklist langkah 1-4.
3. Cek akses: akun pemilik yang membuka `/admin` atau `GET /api/v1/super/overview` ditolak (403 / kembali ke login); Super Admin yang membuka `/dashboard` diarahkan ke `/admin`.
4. Di `/admin/umkm` filter "Menunggu verifikasi" → pendaftar baru muncul; klik Tinjau → drawer berisi profil, alamat, kontak, logo, dan sampel menu berfoto. Setujui (Verify) → usaha langsung tampil di `/umkm` dan detail `/umkm/:slug`.
5. Tolak dengan alasan → dashboard pemilik menampilkan alasan + tombol "Perbaiki & Ajukan Ulang" → status kembali `pending`.
6. Suspend → usaha hilang dari `/umkm` dan `/umkm/:slug` (404); Aktifkan Kembali → muncul lagi.
7. Selama `pending`, `POST /api/v1/admin/schedule` dan `POST /api/v1/admin/products/:id/ideas` balas 403 (fitur generate konten terkunci).
8. `/admin/moderation` → tombol Hide from Directory menghilangkan konten dari `/`, `/umkm/:slug` (galeri promo) dan `/api/v1/public/feed`, tanpa menghapus data.
9. Semua aksi di atas muncul di Audit log (`GET /api/v1/super/audit-logs`): verify_umkm, reject_umkm, suspend_umkm, hide_post, resubmit_umkm — lengkap dengan `admin_id` (username admin).
10. UX dashboard: spinner saat proses, toast sukses/gagal, modal konfirmasi saat hapus menu / arsip konten, tanpa overflow horizontal di lebar 390px.
11. Seed: `warung-bu-sri` (VERIFIED) dan `kedai-kopi-pelangi` (PENDING, 2 menu berfoto) — keduanya `/ demo123`; akun platform `admin` / `admin123`.
12. Banner PENDING menampilkan progres persiapan ("x dari 4 langkah selesai"); langkah 2 checklist butuh 3 menu **berfoto** (`menus_with_photo`).

## 9. AI asli, poster studio, kuota

1. Mode mock (default): `.env` `AI_MODE=mock` → `POST /api/v1/admin/schedule {"days":7}` membalas 201, 7 draf dengan `content_type` bergilir PROMO/HIGHLIGHT/STORYTELLING/TIPS, `hook` <= 8 kata, `badge_text` + `visual_text` (sub-headline) terisi, poster PNG ter-render; `ai_used` naik 1.
2. Mode live: isi `LLM_API_KEY` (Gemini: `LLM_PROVIDER=gemini`, default base `https://generativelanguage.googleapis.com/v1beta/openai`; atau `openrouter`), `AI_MODE=live` → `overview.ai_mode = live`. Respons LLM rusak/ bukan JSON → retry sampai 3x (pesan koreksi dikirim), tetap gagal → error jelas + tercatat `ai_usage_logs.ok = 0`.
3. Regenerate 1 slot: `POST /api/v1/admin/posts/:id/regenerate` → hanya post itu berubah (jenis konten/teks beda), post lain tidak tersentuh, kuota +1.
4. Kuota habis: jalankan API dengan `AI_MONTHLY_QUOTA=5` setelah 5 generate → `schedule`/`ideas`/`regenerate` balas 429 `kuota generate AI habis`.
5. `/dashboard` menampilkan kartu "Kuota AI bulan ini (mode ...)" (sisa/terpakai), `/dashboard/calendar` menampilkan baris "Sisa kuota AI: x dari y generate bulan ini (mode ...)".
6. `/dashboard/posters` (studio): pilih menu → pilih template (Minimal Clean / Bold Promo / Warm Culinary) → Render Poster → preview PNG tampil (1080x1080 / 1080x1350), tombol "Buka / unduh PNG" jalan, "Simpan ke jadwal konten" membuat draf baru dengan `template_id` + `rendered_poster_url`.
7. Cek visual poster: badge, headline (word-wrap, tidak terpotong), sub-headline, harga tidak muncul dua kali, pita nama toko warna `brand_color`.
8. Tanpa overflow horizontal di lebar 390px untuk `/dashboard`, `/dashboard/calendar`, `/dashboard/posters`.

## 10. AI Settings & API Key Manager (`/admin/ai`, role SUPER_ADMIN)

1. RBAC: token UMKM memanggil `GET /api/v1/super/ai/overview` → 403. Login admin (`admin`/`admin123`) → `/admin/ai` tampil 3 tab.
2. Provider: ubah `base_url`/`default_model`/`priority`/`timeout_ms`, simpan → tersimpan, `ai_providers.updated_at` berubah, audit `ai_provider_update` tercatat.
3. Tambah key: pilih provider + label + secret → respons hanya `masked_key` (`••••9xQ2`), tidak ada `key_encrypted`/plaintext. Cek DB: kolom `key_encrypted` = base64 nonce+ciphertext (bukan plaintext). Audit `ai_key_add` tanpa nilai secret.
4. Test Key: `POST /api/v1/super/ai/keys/:id/test` → `last_test_status = "ok: ..."` (key valid) atau `"gagal: ..."` (key salah); `last_tested_at` terisi; key COOLDOWN yang sukses di-test kembali ACTIVE.
5. Rotasi key: tambah key kedua, nonaktifkan key pertama (toggle → `DISABLED`) → `POST /api/v1/admin/schedule` memakai key kedua. Hapus key kedua → balik ke key pertama.
6. Cooldown + fallback: key yang dibalas 429/5xx/timeout provider → status `COOLDOWN`, `cooldown_until` ~5 menit, `error_count` naik; gateway lanjut ke key lain / provider fallback; kalau semua gagal dan `ALLOW_MOCK_FALLBACK=true` → draf mock tetap jadi (HTTP 201). `Reset Cooldown` → `ACTIVE`, `error_count = 0`.
7. Routing: `PUT /api/v1/super/ai/routing` untuk `WEEKLY_CALENDAR` / `REGEN_SLOT` / `MENU_OCR` (primary, fallback, model, temperature, max_tokens, aktif). Nilai temperature/max_tokens ikut terkirim ke provider.
8. Mode & kuota: tab Routing & Limits → toggle `AI_MODE` (`live`/`mock`) dan `monthly_quota` → `overview.ai_mode` dan sisa kuota di `/dashboard` ikut berubah tanpa restart. `AI_MODE=mock` tidak memanggil provider sama sekali.
9. Cache: perubahan admin berlaku < 45 detik (invalidasi langsung saat simpan), tanpa restart server.
10. Audit log (`GET /api/v1/super/audit-logs`) memuat `ai_provider_update`, `ai_key_add`, `ai_key_test`, `ai_key_toggle`, `ai_key_reset_cooldown`, `ai_key_delete`, `ai_routing_update`, `ai_settings_update` — tidak ada nilai secret di kolom mana pun.
11. UI 390px: 3 tab tanpa overflow; daftar key hanya menampilkan `••••last4`; tombol Hapus minta konfirmasi.

## 11. Auto-post scheduler & social publisher (Tahap 8)

Jalankan API dengan `PUBLISH_MODE=mock PUBLISH_MOCK_LATENCY_MS=50 PUBLISH_RETRY_BASE_SECONDS=1 PUBLISH_MAX_RETRIES=3` dan worker: `PUBLISH_MODE=mock PUBLISH_RETRY_BASE_SECONDS=1 QUEUE_POLL_SECONDS=1 go run ./cmd/worker` (atau pakai `POST /api/v1/super/publish/run-due` sebagai admin).

1. Migrasi: DB lama (sebelum Tahap 8) dibuka API → `content_posts` punya kolom `attempts, max_retries, next_retry_at, idempotency_key, locked_at, posted_at`; `social_accounts` punya `account_handle, external_account_id, token_encrypted, token_expires_at`; token plaintext lama otomatis terenkripsi (tidak ada nilai `tok-...` di kolom `token_encrypted`).
2. Akun medsos: `POST /api/v1/admin/social-accounts {platform, account_handle, external_account_id, access_token, token_expires_at}` → baris tersimpan dengan `token_encrypted` base64 (bukan plaintext), `status = connected`; `token_expires_at` di masa lalu → `status = expired`; `GET /api/v1/admin/social-accounts` tidak pernah mengembalikan token, hanya `token_status` (`tersimpan`/`kosong`) + `publish_mode`.
3. Happy path: draft (ada poster) → approve → schedule ke waktu lewat → worker ambil → `posting` → `posted`, `remote_post_id` terisi format `mock-<platform>-<postID>-<hhmm>`, `posted_at` + `attempts = 1` terisi, satu baris `social_publish_logs` status `success` `response_code 200`.
4. Idempotency: set post yang sudah `posted` kembali ke `scheduled` (dengan `scheduled_at` sama) → worker/run-due jalan lagi → tidak ada kiriman kedua: log baru `skipped`, status tetap `posted` dengan `remote_post_id` lama.
5. Gagal + backoff: jalankan worker dengan `FORCE_FAIL_RATE=1` → tiap gagal `attempts` naik dan `next_retry_at` maju (1s, 2s, 4s …), log `failed` dengan `error_message`; setelah `attempts = max_retries` status jadi `failed` permanen (tidak diambil worker lagi).
6. Retry manual: `POST /api/v1/admin/posts/:id/retry` (tombol **Retry** di `/dashboard/calendar`) → status `scheduled`, `attempts` kembali 0; worker dengan `FORCE_FAIL_RATE=0` → `posted` + log `success`; semua log percobaan tetap tersimpan berurutan `attempt_no`.
7. Meta guard: `PUBLISH_MODE=meta` tanpa token akun / token kedaluwarsa → publish gagal terkontrol `response_code 401` + `error_message` jelas, proses tidak crash. (`go test ./internal/social/` menguji mock validasi caption/gambar kosong = 400 dan `FORCE_FAIL_RATE=1`.)
8. UI UMKM: `/dashboard/accounts` tampil status koneksi akun, mode publish, riwayat 20 publish terakhir (status, kode, error, id eksternal); `/dashboard/calendar` punya filter `publishing`, tombol **Publish Now (Mock/Test)** untuk `approved`/`scheduled`, tombol **Retry** untuk `failed`, baris `percobaan X/max · coba lagi · tayang · id remote`.
9. UI Super Admin: `/admin` panel "Antrean auto-post" (jatuh tempo, scheduled, publishing, gagal 24 jam, tayang 24 jam) sinkron dengan `GET /api/v1/super/publish/queue`; tombol "Jalankan antrean sekarang" memanggil `POST /api/v1/super/publish/run-due`.
10. RBAC: token UMKM ke `/api/v1/super/publish/*` → 403. Tanpa overflow horizontal di lebar 390px untuk `/dashboard/accounts`, `/dashboard/calendar`, `/admin`.

## 12. WhatsApp approval & quick-upload companion (Tahap 9)

Jalankan API dengan `WA_MODE=mock` (default). Seed usaha demo sudah punya `whatsapp_links` terverifikasi untuk `6281234567890` (nomor `081234567890`).

1. Migrasi: DB lama dibuka API → tabel `whatsapp_links` (`phone_e164, status, verify_code, notify_approval, verified_at, updated_at`) dan `whatsapp_message_logs` (`post_id, direction, provider_message_id UNIQUE, message_type, payload_summary, status`) ada; `products` punya kolom `review_status` (default `approved`).
2. Link nomor: `GET /api/v1/admin/whatsapp` → link seed `verified` + `mode: mock`; `DELETE` lalu `POST /whatsapp/link {phone}` → `status: pending_verify` + `verify_code` 6 digit (hanya tampil di mode mock); `POST /whatsapp/verify {code}` → `verified` + `verified_at`; kode salah → 400.
3. Approval: `POST /api/v1/admin/whatsapp/notify` → satu baris log `outbound/approval_request/sent` berisi nama menu, jadwal, potongan caption, dan perintah 1/2/3.
4. Balas `1`/`SETUJU` lewat `POST /api/v1/whatsapp/webhook` dari `081234567890` → post jadi `scheduled`, muncul di `/dashboard/calendar`, log `inbound/reply` + `outbound/reply`; caption/poster kosong → ditolak dengan pesan alasan.
5. Balas `2`/`REGEN` → konten dibuat ulang (kuota AI dicek; habis → ditolak, tidak ada pemakaian kuota), status kembali siap tinjau dan ringkasan baru dikirim.
6. Balas `3`/`TUNDA` → status kembali `draft` + catatan alasan tersimpan di post (tampil di `/dashboard/calendar`).
7. Idempotency: kirim ulang webhook dengan `message_id` sama → `action: duplikat`, status post tidak berubah, tidak ada log baru; tanpa `message_id`, kiriman kedua di menit yang sama → duplikat juga.
8. Validasi pengirim: `from` nomor tak terhubung → 403; nomor `disabled` atau usaha `verification_status != verified` → 403 dan tidak ada perubahan data.
9. Quick-upload: webhook `media_base64` (PNG) + teks `Bakwan goreng\nharga 1500` → file tersimpan di `data/uploads`, produk baru `review_status: need_review`, balasan berisi link `http://localhost:5173/dashboard/menus`; produk `need_review` TIDAK tampil di `GET /api/v1/public/businesses/warung-bu-sri`; setelah tombol **Setujui menu** di `/dashboard/menus` → `approved` dan tampil publik. Tidak ada publish ke IG/FB dari pesan media.
10. Rate limit: lebih dari `WA_RATE_PER_HOUR` (default 20) outbound per UMKM per jam → pesan ditolak/ditahan, tercatat `rate_limited` di log dan dihitung di ringkasan admin.
11. UI UMKM: `/dashboard/settings` ("Integrasi WA" di navigasi) menampilkan mode, nomor + status, form OTP, toggle notifikasi approval, tombol kirim ringkasan, tombol putuskan (dengan konfirmasi), dan 20 log terakhir. `/dashboard/menus` memberi badge "perlu ditinjau (dari WhatsApp)" + tombol Setujui menu.
12. UI Super Admin: `/admin` panel "WhatsApp companion" (mode WA, nomor terhubung, gagal kirim 24 jam, batas per UMKM per jam, peringatan rate limit) sinkron dengan `GET /api/v1/super/overview` → `whatsapp`.
13. RBAC: token UMKM ke `/api/v1/super/*` → 403. Tanpa overflow horizontal di 390px untuk `/dashboard/settings`, `/dashboard/menus`, `/admin`.

## 13. Sinkronisasi nomor WA dengan Profil UMKM

1. Helper: `normalizePhoneE164(raw, defaultCountryCode='62')` di backend (`service/whatsapp.go`, alias `normalizePhoneID`) dan frontend (`src/lib/phone.js`). `0812-3456-7890`, `+62 812…`, `62 812…`, `8123…` → `62812…`; `go test ./internal/service -run TestNormalizePhone` lolos.
2. Profil sumber tunggal: `PUT /api/v1/admin/profile {...,"whatsapp":"0813-1111-2222"}` → respons `business.whatsapp = "6281311112222"`; `GET /api/v1/admin/whatsapp` → `profile_phone: 6281311112222`, `synced: true`, `link.phone_e164 = 6281311112222`, `link.status = pending_verify`, `verify_code` kosong (belum minta kode), `notify_approval = false`.
3. Nomor lama ditolak: webhook dari `081234567890` setelah ganti profil → 403 "nomor WhatsApp belum terhubung".
4. Verifikasi ulang: `POST /api/v1/admin/whatsapp/link` (tanpa body) → kode 6 digit ke nomor profil; `POST /api/v1/admin/whatsapp/verify {code}` → `verified`; webhook dari nomor baru (format `+62 813 1111 2222`) → diterima.
5. Aktivasi diblokir saat belum verifikasi: `PUT /api/v1/admin/whatsapp/notify {enabled:true}` setelah ganti nomor tapi sebelum verify → 400 "verifikasi nomor WhatsApp di Profil Usaha dulu".
6. Profil tanpa nomor: `PUT /api/v1/admin/profile {...,"whatsapp":""}` → link jadi `disabled`, `profile_phone: ""`, `synced: false`; `POST /api/v1/admin/whatsapp/link` → 400 "isi nomor WhatsApp di Profil Usaha dulu".
7. Jejak perubahan: `admin_audit_logs` punya baris `action = wa_link_sync` dengan catatan `nomor WA berubah: <lama> -> <baru>`; `whatsapp_message_logs` punya baris `message_type = system`, `status = synced`, `payload_summary` berisi nomor lama → baru.
8. UI `/dashboard/settings`: nomor profil tampil read-only + badge "Tersinkron dengan Profil" + link "Ubah di Profil Usaha"; tidak ada input nomor terpisah. Tanpa nomor profil → peringatan merah + tombol verifikasi tidak muncul. `/dashboard/profile`: input WhatsApp menampilkan hint nomor akan disimpan sebagai `628xx` dan perubahan memicu verifikasi ulang. Tanpa overflow horizontal di 390px.

## 14. Hardening keamanan (audit 28 Dec 2026)

1. `curl -i http://localhost:3000/media/.ai_vault_secret` -> 404; `curl -i http://localhost:3000/media/sellora.db` -> 404; file upload -> 200 di `/media/<file>`; poster -> 200 di `/posters/<file>`.
2. Secret vault tidak ada lagi di `data/.ai_vault_secret`; ada di `~/.hermes/secrets/sellora_ai_vault_secret` (0600). Rotasi: `go run ./cmd/vault-reencrypt -db ../data/sellora.db -old <lama> -new <baru>`.
3. Login usaha lain lalu `DELETE /api/v1/admin/social-accounts/<id milik usaha 1>` -> 404, akun usaha 1 tetap ada.
4. Instance `APP_ENV=prod WA_MODE=live WA_APP_SECRET=<x>`: `POST /api/v1/whatsapp/webhook` tanpa header / header salah -> 401; header `X-Hub-Signature-256: sha256=<hmac>` benar -> lolos (403 untuk nomor tak terhubung). `WA_MODE=mock APP_ENV=prod` -> mock dipaksa live (unsigned -> 401).
5. Login username tak ada vs password salah -> body 401 identik: `{"error":"unauthorized","message":"input tidak valid: kredensial salah"}`.
6. Login benar setelah migrasi -> `businesses.password_hash` jadi `bcrypt$...`; token sesi lama (`expires_at=''`) -> 401 "sesi kedaluwarsa"; sesi baru `expires_at` +7 hari.
7. Login salah 10x untuk slug sama -> 401 x10, ke-11 -> 429.
8. `POST /api/v1/admin/whatsapp/link` 4x berturut -> 201, 201, 201, 429.
9. Header keamanan ada di respons: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Content-Security-Policy`.
10. `go test ./...`, `go vet ./...`, `npx vite build` lolos.

## 15. Schedule konten: `scheduled_at` wajib (fix "Schedule post #8 gagal")

1. Post `approved` dengan `scheduled_at` kosong (mis. post #8 ide baru, `day_index=0`): backend `POST /api/v1/admin/posts/8/schedule` body `{}` -> 400 `input tidak valid: scheduled_at wajib diisi (post belum punya jadwal, pilih tanggal & jam dulu)`.
2. `scheduled_at` bukan RFC3339 (mis. `"besok pagi"`) -> 400 `scheduled_at harus RFC3339, contoh 2026-12-24T10:00:00Z`.
3. Body valid `{"scheduled_at":"<ISO UTC>"}` -> 200, status `scheduled`, `scheduled_at` tersimpan UTC.
4. UI `/dashboard/calendar`: tiap post `approved` punya input `datetime-local` (aria-label `Tanggal dan jam jadwal post #<id>`). Default: `scheduled_at` post kalau ada (post #6 -> `2027-01-02T17:00` lokal WIB), kalau kosong pakai `post_time` berikutnya (post #8 -> `2026-12-29T11:30`). Tombol Schedule disabled kalau input kosong.
5. Klik Schedule post #8: Network payload `POST /api/v1/admin/posts/8/schedule` body `{"scheduled_at":"2026-12-29T04:30:00.000Z"}`, 1 request, 1 toast `Schedule post #8 berhasil`, status jadi `scheduled`.
6. Error hanya 1 toast (`Schedule post #<id> gagal: <message>`), tidak ada toast ganda.
