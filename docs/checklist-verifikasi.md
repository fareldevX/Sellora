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
