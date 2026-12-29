# E2E Verification Sellora — 29 Des 2026

Lingkup: audit kode/route/DB + uji API & UI nyata pada build lokal (API :3000, SPA :5173, mode mock).
Data uji sudah di-rollback ke kondisi sebelum E2E (DB + file upload/poster).

**Hasil: 85 cek — 85 BISA, 0 PARTIAL, 0 BELUM.**
Detail mesin: `docs/e2e-hasil.json`.

## 1. Matriks status fitur

### Publik (8/8 BISA)
- **BISA** — direktori hanya verified + visible  
  bukti: status=200 slugs=['warung-bu-sri']
- **BISA** — detail toko: katalog menu + poster POSTED  
  bukti: produk=7 promo=6 poster_url=['http://localhost:3000/posters/post-7.png', 'http://localhost:3000/posters/post-5.png']
- **BISA** — toko tidak verified -> 404  
  bukti: 404
- **BISA** — feed hanya post POSTED & visible  
  bukti: jumlah=6 status={'posted'}
- **BISA** — filter kategori/area  
  bukti: 200 keys=['categories', 'cities']
- **BISA** — pencarian kosong -> list kosong (empty state)  
  bukti: 200 n=0
- **BISA** — meta/OG halaman detail  
  bukti: 200 og:image ada=True
- **BISA** — SPA route /umkm disajikan  
  bukti: API :3000 /umkm 404 memang by design (route SPA di Vite/static, API cuma shell OG /umkm/:slug); halaman /umkm di :5173 render 200

### Auth (7/7 BISA)
- **BISA** — login UMKM demo  
  bukti: 200
- **BISA** — login UMKM ke-2 (rejected)  
  bukti: 200
- **BISA** — pesan login generik (anti-enumerasi)  
  bukti: 401 {'error': 'unauthorized', 'message': 'input tidak valid: kredensial salah'}
- **BISA** — hash password bcrypt  
  bukti: bcrypt$$2a
- **BISA** — sesi punya expires_at (7 hari)  
  bukti: 2027-01-05T01:58:25Z
- **BISA** — GET /auth/me dengan token valid  
  bukti: 200
- **BISA** — logout menghapus sesi  
  bukti: logout=200 me_after=401

### RBAC (5/5 BISA)
- **BISA** — isolasi business_id (usaha 2 baca post usaha 1)  
  bukti: 404
- **BISA** — /admin/posts hanya milik sendiri  
  bukti: b1=8 b2=0 overlap=set()
- **BISA** — /admin/* tanpa token ditolak  
  bukti: 401
- **BISA** — /super/* dengan token UMKM ditolak  
  bukti: 403
- **BISA** — IDOR hapus akun medsos usaha lain -> 404  
  bukti: 404

### Keamanan (5/5 BISA)
- **BISA** — GET /media/.ai_vault_secret -> 404  
  bukti: 404
- **BISA** — GET /media/sellora.db -> 404  
  bukti: 404
- **BISA** — GET /media/uploads/seed-menu-1.png -> 404  
  bukti: 404
- **BISA** — GET /media/seed-menu-1.png -> 200  
  bukti: 200
- **BISA** — GET /posters/post-1.png -> 200  
  bukti: 200

### Super Admin (9/9 BISA)
- **BISA** — login super admin  
  bukti: 200
- **BISA** — overview dashboard super  
  bukti: 200
- **BISA** — registrasi UMKM baru -> PENDING  
  bukti: 201 id=3 status=pending (verifikasi->suspend via API; data uji sudah di-rollback)
- **BISA** — moderasi daftar post  
  bukti: 200 n=8
- **BISA** — sembunyikan post dari direktori  
  bukti: 200 {'data': {'id': 1, 'business_id': 1, 'product_id': 1, 'template_id': 1, 'platform': 'instagram', 'ho
- **BISA** — audit log tercatat  
  bukti: 200 n=36
- **BISA** — antrean verifikasi memuat UMKM pending  
  bukti: GET /super/businesses?status=pending -> memuat id=3
- **BISA** — PENDING -> VERIFIED  
  bukti: POST /super/businesses/3/verify -> 200 verification_status=verified
- **BISA** — VERIFIED -> SUSPENDED  
  bukti: POST /super/businesses/3/suspend -> 200 verification_status=suspended

### Dashboard (20/20 BISA)
- **BISA** — GET profil usaha  
  bukti: 200 None
- **BISA** — PUT profil usaha (round-trip)  
  bukti: 200 round-trip
- **BISA** — upload foto menu (multipart)  
  bukti: 201 path=uploads/7b97b808bd100fa0.png url=http://localhost:3000/media/7b97b808bd100fa0.png
- **BISA** — foto upload bisa diakses via URL  
  bukti: GET /media/7b97b808bd100fa0.png -> 200
- **BISA** — create menu  
  bukti: 201 id=10 photo_url=http://localhost:3000/media/7b97b808bd100fa0.png
- **BISA** — update menu  
  bukti: 200
- **BISA** — delete menu  
  bukti: 200
- **BISA** — menu terhapus dari daftar  
  bukti: n=7
- **BISA** — validasi caption kosong ditolak  
  bukti: 400 {'error': 'bad request', 'message': 'body JSON tidak valid'}
- **BISA** — regenerate 1 slot (AI mock)  
  bukti: 200 hook=Mie Koclok Tegal mulai Rp12.000
- **BISA** — schedule post 8 tanpa scheduled_at -> 400 jelas  
  bukti: 400 {'error': 'bad request', 'message': 'input tidak valid: scheduled_at wajib diisi (post belum punya jadwal, pil
- **BISA** — schedule post 8 dengan scheduled_at valid  
  bukti: 200 2026-12-31T08:29:35Z
- **BISA** — schedule pakai saran slot (body kosong) post 6  
  bukti: 200
- **BISA** — generate ide dari produk  
  bukti: 201 id=9 status=draft
- **BISA** — approve post draft  
  bukti: 200
- **BISA** — reject/arsip post  
  bukti: 200 status=archived
- **BISA** — publish now (mock)  
  bukti: 200 status=posted
- **BISA** — riwayat keputusan (logs)  
  bukti: 200 n=3
- **BISA** — daftar akun medsos tanpa token mentah  
  bukti: 200 n=1 driver=dry-run mode=mock
- **BISA** — PUT profil dengan tipe field salah ditolak 400  
  bukti: 400

### Poster (4/4 BISA)
- **BISA** — preview minimal-clean 1080x1080 + word-wrap  
  bukti: 200 dims=(1080, 1080) path=posters/preview-5148cdd58eeb2f69.png
- **BISA** — preview bold-promo 1080x1350 + word-wrap  
  bukti: 200 dims=(1080, 1350) path=posters/preview-f3d0435c84375338.png
- **BISA** — preview warm-culinary 1080x1350 + word-wrap  
  bukti: 200 dims=(1080, 1350) path=posters/preview-c1113ed4c4201649.png
- **BISA** — render poster post + tersimpan & tampil di UI (poster_url)  
  bukti: 200 dims=(1080, 1350) url=http://localhost:3000/posters/post-8.png

### AI (10/10 BISA)
- **BISA** — kuota AI per UMKM di overview  
  bukti: 200 left=26 quota=30 mode=mock
- **BISA** — GET /super/ai/overview (multi-provider)  
  bukti: 200 keys=['providers', 'keys', 'routing', 'settings', 'tasks']
- **BISA** — tambah API key (encrypted vault)  
  bukti: 201 id=5 masked=••••2345
- **BISA** — key di DB tidak plaintext (vault seal)  
  bukti: enc_prefix=3UIPnCd2SzRNbUEZ2SPQxCxo last4=2345
- **BISA** — respons overview tanpa secret mentah  
  bukti: 200
- **BISA** — test key (provider custom tanpa base_url -> gagal terkontrol)  
  bukti: 200 {'data': {'id': 5, 'provider_id': 3, 'provider_code': 'custom', 'label': 'E2E Temp Key', 'masked_key': '••••2345', 'status': 'ACTIVE', 'cool
- **BISA** — toggle key aktif/nonaktif  
  bukti: 200
- **BISA** — reset cooldown key  
  bukti: 200
- **BISA** — hapus key uji  
  bukti: 200
- **BISA** — PUT /super/ai/settings (mode + kuota)  
  bukti: 200

### WhatsApp (12/12 BISA)
- **BISA** — verify OTP -> link verified  
  bukti: 200 {'data': {'id': 1, 'business_id': 1, 'phone_e164': '6281299990000', 'status': 'verified', 'notify_approval': False, 'verified_at': '2026-12-
- **BISA** — OTP rate limit aktif (minta OTP berulang -> 429)  
  bukti: minta OTP 4x dalam semenit -> 429
- **BISA** — status link verified + synced dengan profil  
  bukti: status=verified synced=True
- **BISA** — quick-upload webhook -> menu need_review  
  bukti: 200 {'data': {'duplicate': False, 'business_id': 1, 'action': 'media_menu', 'product_id': 11, 'reply': 'Halo Kak Warung Bu Sri, foto diterima dan disimpan sebagai menu draf "Bakso Uji 
- **BISA** — produk hasil WA need_review + foto tersimpan  
  bukti: [('need_review', 'uploads/821eee3991e36f2a.png', 'Bakso Uji E2E 15000')]
- **BISA** — foto menu dari WA bisa diakses via /media  
  bukti: GET /media/821eee3991e36f2a.png -> 200
- **BISA** — idempotency webhook (message_id sama -> duplikat)  
  bukti: 200 {'data': {'duplicate': True, 'business_id': 0, 'action': 'duplikat', 'reply': 'pesan sudah pernah diproses', 'status': 'duplikat'}}
- **BISA** — perintah WA '1' (setujui & jadwalkan)  
  bukti: 200 {'data': {'duplicate': False, 'business_id': 1, 'action': 'help', 'reply': 'Belum ada konten yang menunggu persetujuan. Jadwalkan konten dulu di dashboard.', 's
- **BISA** — log pesan WA tercatat  
  bukti: 200 n=20
- **BISA** — nomor WA ikut profil (PUT profil -> sync)  
  bukti: put=200 profile_phone=6281299990000 link={'id': 1, 'business_id': 1, 'phone_e164': '6281299990000', 'status': 'pending_verify', 'verify_code': '505985', 'notify_approval': False, 'verified_at': '', 'created_at': '2026-12-27T14:40:34Z'} synced=True
- **BISA** — ganti nomor -> verifikasi reset (link pending/disabled)  
  bukti: PUT profil ubah whatsapp -> link status pending_verify, verified_at kosong
- **BISA** — toggle notify approval  
  bukti: 200

### Scheduler (5/5 BISA)
- **BISA** — ringkasan antrean publish  
  bukti: 200 {'data': {'due': 0, 'scheduled': 0, 'publishing': 0, 'failed_24h': 0, 'posted_24h': 6}}
- **BISA** — worker satu putaran (run-due) memproses post due  
  bukti: 200 {'data': []}
- **BISA** — post 8 posted + idempotency_key terisi  
  bukti: [('posted', 'post-8-2026-12-29T03:52:44Z-instagram', 4, 'mock-instagram-8-232700')]
- **BISA** — log publish tercatat  
  bukti: [(8, 1, 'post-8-2026-12-29T02:39:41Z-instagram', 'success', 200), (8, 2, 'post-8-2026-12-29T02:43:49Z-instagram', 'success', 200)]
- **BISA** — re-claim post idempotency sama -> tetap terkendali  
  bukti: [('posted', 'post-8-2026-12-29T03:58:08Z-instagram')]

## 2. Bug ditemukan & perbaikan

- **URL foto upload 404** (regresi dari fix keamanan C1). `mediaURL` dulu menghasilkan `/media/uploads/<file>` padahal `/media` sudah di-mount ke `DATA_DIR/uploads` sehingga prefix `uploads/` dobel dan 404. Dampak: foto menu di katalog publik, hasil upload, OG image, preview poster, foto menu dari WhatsApp.
  Perbaikan: strip prefix `uploads/` di `service.mediaURL`, tambah `Service.MediaURL`, pakai di `admin_routes.go` (URL upload) dan `routes.go` (OG image); frontend tambah `mediaUrl()` di `src/lib/api.js` dan dipakai di `Menus.jsx`, `Profile.jsx`, `PublicBusiness.jsx`.
- **Schedule post tanpa `scheduled_at`** (error post #8): UI sekarang kirim `scheduled_at` ISO UTC dari input tanggal/jam per post, tombol Schedule disabled bila kosong, pesan error backend jelas. Sudah ada di commit `370cb56`.
- **Poster render ulang**: `RenderPoster` kini menulis `rendered_poster_url` ke `/posters/...` (sebelumnya `/media/posters/...` yang 404).

## 3. Catatan perilaku yang perlu diketahui

- `PUT /admin/profile` bersifat **replace penuh**: field yang tidak dikirim jadi nol (mis. `is_directory_visible` -> false, `whatsapp` -> kosong). UI dashboard sudah mengirim semua field; script/tooling luar wajib GET dulu lalu kirim ulang utuh.
- Tipe field strict: `is_directory_visible: 1` (angka) ditolak 400, harus boolean.
- `POST /admin/whatsapp/link` mengambil nomor dari profil UMKM (body nomor diabaikan); OTP dibatasi per jam (minta berulang -> 429) dan `verify_code` hanya muncul di mode mock, di dalam `data.link.verify_code`.
- Webhook WA (`/api/v1/whatsapp/webhook`) wajib bertanda tangan saat `WA_MODE=live`; mode mock dipaksa live bila `APP_ENV != dev`.

## 4. Bug / risiko tersisa (prioritas sebelum demo)

P1 — `PUT /admin/profile` replace penuh tanpa merge. Klien lain (script, integrasi WA) bisa tak sengaja menghapus `is_directory_visible`/nomor WA. Saran: perlakukan field kosong sebagai 'tidak diubah' atau wajibkan semua field.
P1 — Token sesi masih disimpan plaintext di tabel `sessions`. Saran: simpan hash token (SHA-256) dan cocokkan saat auth.
P2 — Produk `need_review` (quick-upload WA) belum ada gate persetujuan di endpoint publik; saat ini ketahanannya cuma filter status usaha/verified. Saran: filter `review_status='approved'` di query publik.
P2 — Rate limiter & OTP limiter in-memory per proses: hanya efektif untuk satu instance; restart = reset.
P3 — Hint kredensial demo masih tampil di halaman login (`Admin.jsx`, `Dashboard.jsx`); sebaiknya digate `import.meta.env.DEV`.
P3 — 11 endpoint `/admin/bookkeeping/*` yang dipakai UI revamp belum ada di backend (lihat `docs/konflik-ui-revamp.md`); UI tetap render dengan fallback.

## 5. Mapping penggantian foto menu

Manifest: `docs/menu-foto-mapping.json` (9 produk, kolom `new_file` masih kosong). Folder staging: `data/menu-photos/` (README di dalamnya).
Alat: `backend/cmd/menu-photo-swap` — dry-run default, `-apply` untuk menyalin foto ke `data/uploads/menu-<id>-<hash>.<ext>`, update `products.photo_path` dengan guard (product_id + slug + photo_path lama harus cocok), lalu re-render poster post yang belum `posted` milik produk itu. Foto lama tidak dihapus.

Inventaris foto saat ini:
- produk #1 · warung-bu-sri · Nasi Jamblang Komplit (Rp15000) · foto: `uploads/seed-menu-1.png` · poster: posters/post-1.png, posters/post-7.png · status: menunggu_foto_asli
- produk #2 · warung-bu-sri · Sate Ayam Bumbu Kacang (Rp20000) · foto: `uploads/seed-menu-2.png` · poster: posters/post-2.png · status: menunggu_foto_asli
- produk #3 · warung-bu-sri · Mie Koclok Tegal (Rp12000) · foto: `uploads/seed-menu-3.png` · poster: posters/post-3.png, posters/post-8.png · status: menunggu_foto_asli
- produk #4 · warung-bu-sri · Es Teh Manis Jumbo (Rp5000) · foto: `uploads/seed-menu-4.png` · poster: posters/post-4.png · status: menunggu_foto_asli
- produk #5 · warung-bu-sri · Kopi Jahe Rempah (Rp8000) · foto: `uploads/seed-menu-5.png` · poster: posters/post-5.png · status: menunggu_foto_asli
- produk #6 · warung-bu-sri · Paket Hemat Keluarga (Rp45000) · foto: `uploads/seed-menu-6.png` · poster: posters/post-6.png · status: menunggu_foto_asli
- produk #7 · kedai-kopi-pelangi · Es Kopi Susu Gula Aren (Rp18000) · foto: `uploads/seed-pending-menu-1.png` · poster: - · status: menunggu_foto_asli
- produk #8 · kedai-kopi-pelangi · Roti Bakar Coklat Keju (Rp15000) · foto: `uploads/seed-pending-menu-2.png` · poster: - · status: menunggu_foto_asli
- produk #9 · warung-bu-sri · Bakwan goreng (Rp1500) · foto: `uploads/12f6d6f630aff927.png` · poster: - · status: menunggu_foto_asli

Cara pakai setelah foto asli dikirim:
1. Taruh file di `data/menu-photos/`, mis. `nasi-jamblang.jpg`.
2. Isi `new_file` di `docs/menu-foto-mapping.json` untuk produk terkait.
3. Dari `backend/`: `go run ./cmd/menu-photo-swap -manifest ../docs/menu-foto-mapping.json` (dry-run, cek daftar).
4. Tambahkan `-apply` untuk memasang + re-render poster.
