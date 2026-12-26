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
