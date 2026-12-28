# Remediasi Audit Keamanan Sellora - 28 Dec 2026

Tindak lanjut `docs/audit-keamanan-2026-12-28.md`. Perilaku benar yang lama tidak diubah (RBAC, filter publik, masking key AI, sinkronisasi nomor WA, idempotency WA).

## Batch 1 - CRITICAL

### C1. `/media` menyajikan seluruh DATA_DIR - DIPERBAIKI
- `backend/internal/httpapi/routes.go`: `app.Static("/media", cfg.UploadsDir())` + `app.Static("/posters", cfg.PostersDir())`; middleware menolak path dengan segmen berawalan `.` (404).
- `backend/internal/service/service.go`: `mediaURL` memetakan `posters/...` ke `/posters/...`; `/umkm/:slug` OG image di `routes.go` ikut menyesuaikan; `frontend/src/app/public/PublicBusiness.jsx` ikut menyesuaikan.
- `backend/internal/aivault/vault.go`: `LoadSecret` default pindah ke `~/.hermes/secrets/sellora_ai_vault_secret` (0600, dir 0700); file lama `data/.ai_vault_secret` dibaca sekali lalu dipindah otomatis. Env `AI_VAULT_SECRET` tetap prioritas.
- Rotasi: `backend/cmd/vault-reencrypt/main.go` - `go run ./cmd/vault-reencrypt -db ../data/sellora.db -old <lama> -new <baru>`, lalu set `AI_VAULT_SECRET=<baru>` + restart; ganti API key di `/admin/ai`.
- Bukti: `GET /media/.ai_vault_secret` -> 404, `GET /media/sellora.db` -> 404, `GET /media/<upload>` -> 200, `GET /posters/<poster>` -> 200, file secret sudah tidak ada di `data/`.

### C2. IDOR hapus akun medsos - DIPERBAIKI
- `internal/service/admin.go`: `DeleteSocialAccount(businessID, id)` -> `DELETE FROM social_accounts WHERE id = ? AND business_id = ?`, rows 0 -> `ErrNotFound`.
- `internal/httpapi/admin_routes.go`: panggil dengan `businessID(c)`.
- Bukti: owner `kedai-kopi-pelangi` `DELETE /admin/social-accounts/1` -> 404; akun usaha 1 tetap ada; id 9999 -> 404.

### C3. Webhook WA tanpa signature - DIPERBAIKI
- `internal/config/config.go`: `APP_ENV` (default `dev`), `WA_APP_SECRET`.
- `internal/httpapi/routes.go`: mode live wajib `X-Hub-Signature-256` = `sha256=<hex HMAC-SHA256(raw body, WA_APP_SECRET))`, banding `hmac.Equal`; secret kosong/header hilang -> 401. Rate limit webhook 60/menit per IP.
- `internal/service/service.go`: `WA_MODE=mock` di luar `APP_ENV=dev` dipaksa `live` (mock ditolak).
- Bukti (instance `PORT=3101 APP_ENV=prod WA_MODE=live WA_APP_SECRET=...`): tanpa signature -> 401, signature salah -> 401, signature benar -> lolos ke handler (403 nomor tak terhubung). `WA_MODE=mock APP_ENV=prod` pada port 3102 -> unsigned webhook 401 (dipaksa live, log `wa: WA_MODE=mock ditolak ...`).

## Batch 2 - HIGH

### H1. Sesi tanpa kedaluwarsa - DIPERBAIKI
- `backend/db/schema.sql`: `sessions.expires_at TEXT NOT NULL DEFAULT ''`.
- `internal/store/migrate.go`: rebuild tabel `sessions` + `CREATE INDEX idx_sessions_expires ON sessions(expires_at)` (index di migrate, bukan schema.sql, karena schema dijalankan sebelum migrasi dan DB lama belum punya kolomnya).
- `internal/service/auth.go`: `newSession` set `expires_at = now + 7 hari` dan menghapus sesi lama akun yang sama (rotasi); `SessionByToken` menolak/menghapus sesi kosong/lewat waktu; `PruneSessions`; `cmd/worker/main.go` memanggil prune tiap tick.
- Bukti: login -> `expires_at` 7 hari ke depan; token lama dengan `expires_at=''` -> 401 "sesi kedaluwarsa".

### H2. Password SHA-256 + tanpa limit login - DIPERBAIKI
- `internal/service/auth.go`: hash baru `bcrypt$<hash>` (`golang.org/x/crypto/bcrypt`, cost default); verifikasi menerima format lama `sha256$...`; login sukses dengan hash lama langsung rehash; password >72 byte fallback format lama.
- `internal/httpapi/routes.go`: limiter `/auth/login` 10 percobaan gagal / 5 menit per `IP|slug` (reset saat sukses -> 429).
- Bukti: hash DB sesudah login `bcrypt$...`; 10 percobaan gagal -> 401, ke-11 -> 429.

### H3. Token medsos belum dienkripsi - SUDAH ADA (diverifikasi, tanpa perubahan)
- `internal/service/service.go:281` `AddSocialAccount` sudah `aivault.Seal(s.AI.key(), tok)`; dekripsi hanya di `socialAccountFor` (worker); `accountColumns` hanya mengembalikan flag `'tersimpan'/'kosong'`. Migrasi token lama -> terenkripsi juga sudah ada di `migrate.go`.

## Batch 3 - MEDIUM & LOW

### M1. Foto menu `need_review`
- Nama file tetap acak (`randomName`), `/media` dan `/posters` sekarang root langsung ke subdirektori (tanpa directory listing, Fiber static tidak melist isi folder) dan menolak dotfile. Gate auth per file belum ditambahkan (opsional di audit).

### M2. User enumeration - DIPERBAIKI
- `internal/service/auth.go`: user tidak ada, password salah, maupun akun platform salah -> `input tidak valid: kredensial salah`.
- Bukti: respons 401 `{"error":"unauthorized","message":"input tidak valid: kredensial salah"}` byte-identik untuk kedua kasus.

### M3. Retry jitter & idempotency retry manual - DIPERBAIKI
- `internal/service/publish.go`: backoff `base * 2^(n-1)` + jitter 0..25% (`math/rand`); `RetryPost` menulis `idempotency_key = 'manual-<acak>'`; `publishClaimed` memakai key itu (`manual-<acak>-<platform>`) alih-alih key deterministik `post-<id>-<scheduled>-<platform>`.

### M4. Rate limit OTP & inbound - DIPERBAIKI
- `internal/service/limiter.go` (fixed-window in-memory) + `internal/service/whatsapp.go`: OTP maks 3/jam per `business_id` -> 429; inbound webhook maks 30/menit per nomor (dicatat `rate_limited` di log WA) -> 429. Webhook juga dibatasi 60/menit per IP (C3).
- Bukti: OTP 4x berturut -> `201, 201, 201, 429`.

### L2. CORS - DIPERBAIKI
- `internal/config/config.go` `corsOrigins`: split koma, trim, buang kosong, `*` diabaikan di luar `APP_ENV=dev`, fallback `http://localhost:5173`.

### L3. Security headers - DIPERBAIKI
- `internal/httpapi/routes.go`: middleware set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Content-Security-Policy: default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'` (tanpa dependensi helmet).

## Test & build
- Baru: `internal/httpapi/routes_test.go` (`TestValidWASignature`, `TestRateLimiter`), `internal/service/auth_test.go` (`TestPasswordHashBcryptAndLegacy`).
- `go test ./...` semua ok (ai, aivault, httpapi, service, social, wa); `go vet ./...` bersih; `go build ./...`, `sellora-api.exe`, `worker.exe`, `cmd/vault-reencrypt` ok; `npx vite build` ok.

## Sisa / catatan
- Gate auth foto menu `need_review` (M1 opsional) belum dikerjakan.
- Token sesi disimpan plaintext di DB (token bearer) - kalau DB bocor, sesi masih hidup; belum di-hash.
- Belum ada uji beban nyata untuk limiter (in-memory per proses; kalau API di-scale pakai Redis).
- Setelah deploy: set `APP_ENV=prod`, `WA_APP_SECRET`, `AI_VAULT_SECRET`; rotasi secret vault + API key lama karena `data/.ai_vault_secret` sempat terbuka.
