# Sellora (UMKM Content Copilot) - Audit Read-Only 28 Dec 2026

Repo `D:/Projek/sellora` @ `bc40e2a` (feat/mvp-scaffolding). Tidak ada kode diubah. Semua bukti dari baca kode + GET read-only ke API dev yang sedang jalan.

## CRITICAL

### C1. File statis `/media` menyajikan seluruh DATA_DIR (DB + kunci vault)
Bukti: `backend/internal/httpapi/routes.go:54` -> `app.Static("/media", cfg.DataDir)`; `config.go` DataDir default `../data`; isi `data/` = `sellora.db`, `sellora.db-wal`, `.ai_vault_secret`, `uploads/`, `posters/`.
Uji: `curl -i http://localhost:3000/media/.ai_vault_secret` -> `200 application/json? no: text/plain; charset=utf-8` 64 byte, isi secret vault apa adanya. `curl http://localhost:3000/media/sellora.db` -> `200 application/octet-stream`.
Dampak: siapa pun di jaringan bisa unduh DB (hash password, semua token sesi aktif, token medsos, log WA) dan secret vault -> dekripsi semua `ai_api_keys`. API bind `0.0.0.0:3000`.
Fix: `app.Static("/media", filepath.Join(cfg.DataDir, "uploads"))` + route terpisah `/posters` khusus `posters/`; tolak dotfile; pindahkan `.ai_vault_secret` keluar dari DATA_DIR (mis. `~/.hermes/secrets/`) dan env `AI_VAULT_SECRET`; setelah perbaikan, rotasi secret vault + semua API key.

### C2. IDOR hapus akun medsos
Bukti: `admin_routes.go:430-439` -> `svc.DeleteSocialAccount(id)`; `service/admin.go:83-88` -> `DELETE FROM social_accounts WHERE id = ?` tanpa `business_id`. Route lewat `requireOwner` saja, jadi pemilik usaha apa pun bisa hapus akun usaha lain.
Fix: `DeleteSocialAccount(businessID, id)` + `AND business_id = ?`, rows 0 -> `ErrNotFound`.

### C3. Webhook WA tanpa verifikasi signature
Bukti: `routes.go:213-224` langsung `BodyParser` + `HandleWAInbound`; tidak ada `X-Hub-Signature-256`, tidak ada `WA_APP_SECRET` di `internal/config/config.go`/`internal/wa/live.go` (grep kosong). Autentikasi hanya `from` = nomor terdaftar.
Dampak: siapa pun yang tahu/nebak nomor terverifikasi bisa kirim `1` (approve + schedule), `2` (regen, kuota AI), `3`, atau upload menu.
Fix: di mode live wajib raw body + HMAC-SHA256 `X-Hub-Signature-256` dengan `WA_APP_SECRET`, gagal -> 401; tambah rate limit per IP; mode mock hanya boleh aktif kalau `APP_ENV=dev`.

## HIGH

### H1. Sesi tanpa kedaluwarsa
Bukti: `db/schema.sql:150-156` tabel `sessions` tanpa `expires_at`; `service/auth.go:171-188` `SessionByToken` tidak cek umur; `newSession` auth.go:120-131. Token berlaku selamanya sampai logout manual; DB leak (C1) = sesi semua user.
Fix: kolom `expires_at`, tolak > mis. 7 hari, indeks, prune baris lama; rotasi token saat login.

### H2. Password hash SHA-256 + salt, tanpa rate limit login
Bukti: `auth.go:30-33` `sha256(salt+":"+password)` (bukan bcrypt/argon2); `routes.go` `/auth/login` tanpa limiter.
Fix: bcrypt/argon2id (stdlib Go tidak ada, pakai `golang.org/x/crypto`), rehash saat login, limiter per IP+slug.

### H3. Token sesi & secret ikut template API? (cek terpisah)
Business model tidak punya `PasswordHash` (grep kosong) - aman. Account `token_encrypted` tidak di `accountColumns` (service.go:349-350 hanya flag 'tersimpan'/'kosong') - aman. Tidak ada plaintext key AI di respons: `ai_gateway.go:453,588` `MaskedKey = "••••"+last4`. Tapi cek apakah `key_encrypted` dienkripsi saat AddSocialAccount: `service.go:294-299` menyimpan `token_encrypted` apa adanya dari input `AddSocialAccount` (admin_routes.go:418) -> belum ada `aivault.Seal` untuk token medsos. Fix: enkripsi pakai aivault seperti AI key.

## MEDIUM

### M1. Foto menu `need_review` bisa diakses publik lewat /media
Menu kiriman WA disembunyikan dari query publik (`public.go:158-168`) tapi file fotonya tetap tersaji di `/media/uploads/...` tanpa cek status/review. Fix: nama file acak non-tebakan (sudah `randomName`) + terima risiko, atau gate route.

### M2. Login tidak membedakan "user tidak ada" vs "password salah"
`auth.go:77-90, 108` pesan berbeda -> user enumeration. Fix: pesan generik "kredensial salah".

### M3. Worker & publish: lock + retry sudah ada, tapi klaim tidak transaksional lintas batch
Bukti: `publish.go:44-53` `claim` UPDATE bersyarat (atomic, bagus), `releaseStale` 5 menit, `idemKey` `post-<id>-<scheduled>-<platform>` dicek di `publish_logs` status success (publish.go:110-117), retry backoff `RetryBaseSeconds * 2^(n-1)` dibatasi `PublishMaxRetries` (publish.go:189-205). Catatan: retry backoff tanpa jitter; jika `publish_logs` sudah success tapi post di-retry manual statusnya di-reset (publish.go:263) idempotency key sama -> bisa dobel posting di provider yang tidak idempoten. Fix: jitter + idempotency key baru saat manual retry.

### M4. Rate limit WA hanya outbound per UMKM
`WARatePerHour` default 20 dicek outbound; inbound/webhook tidak dibatasi dan OTP request (`POST /admin/whatsapp/link`) tidak dibatasi (bisa spam kode). Fix: limit request OTP (mis. 3/jam) dan webhook per nomor.

## LOW

### L1. /umkm/:slug redirect ke daftar kalau usaha tidak verified - benar (data publik tidak bocor), tapi tetap 302 tanpa pesan. OK.
### L2. CORS `AllowOrigins: cfg.CORSOrigins` string koma - cek apakah parse per-origin benar di config (bukan wildcard). Perlu verifikasi cepat.
### L3. Tidak ada header keamanan (X-Content-Type-Options, CSP) - Fiber tanpa helmet middleware.

## Yang sudah benar (bukti)
- RBAC: `/admin/*` guarded `requireOwner` (role OWNER + business_id != 0, routes.go:262-288), `/super/*` `requireSuperAdmin`; semua akses per-id memakai `ownPost`/`ownProduct` dan service mengecek `BusinessID` (admin_routes.go:554-576; poster_studio.go:21-27,65-71). Pengecualian: C2.
- Filter publik: semua 4 query publik pakai `is_directory_visible = 1 AND verification_status = 'verified'` (public.go:44,109,138,197); produk `need_review` difilter (public.go:158-168); cover pakai `review_status='approved'` (public.go:43).
- AI vault: AES-256-GCM, nonce acak per Seal, secret env/file 0600 (`aivault/vault.go`); kunci hanya `masked_key` di respons; cooldown eksponensial 5m*2^err maks 60m + fallback provider -> mock (`ai_gateway.go:206-260,324-351`). Celah: secret file ikut tersaji publik (C1).
- WA sync: `businesses.whatsapp` sumber tunggal; `UpdateBusiness` normalisasi lalu `SyncWALinkPhone` reset ke `pending_verify` + notify off + audit `wa_link_sync` + log system (admin.go); webhook cek link verified + business verified + nomor cocok profil (`whatsapp.go:412-425`). Super Admin tidak punya route yang mengubah `whatsapp` (super_routes.go hanya verify/reject/suspend/activate) -> tidak ada jalur edit admin yang lolos dari sinkronisasi.
- WA idempotency: `provider_message_id` unik + cek COUNT sebelum proses, fallback kunci turunan nomor|isi|menit (`whatsapp.go:394-410`).

## Prioritas perbaikan
1. C1 (static /media) - rotasi secret + key setelah fix, paling mendesak.
2. C2 delete social account -> tambah business_id.
3. C3 signature webhook + rate limit.
4. H1 expiry sesi, H2 bcrypt, H3 enkripsi token medsos.
5. M1-M4, L2-L3.
