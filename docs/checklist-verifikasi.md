# Checklist verifikasi pertama kali jalan

> Urutan ini sudah dijalankan dan lolos di mesin Windows (Go 1.24.6, Node 25). Tanpa Docker, tanpa Redis, tanpa API key.

## 1. Backend

```bash
cd backend
cp .env.example .env
go mod tidy
go run ./api
```

Harapan: log `Sellora API jalan di 0.0.0.0:3000 (db=../data/sellora.db, ...)`.

Cek cepat:

```bash
curl -s http://localhost:3000/health
curl -s http://localhost:3000/ready
curl -s http://localhost:3000/api/v1/templates
```

Harapan: `{"status":"ok"}`, `{"status":"ready"}`, dan 3 template (`promo-bold`, `menu-card`, `story-flash`).

## 2. Alur end-to-end (terminal kedua)

```bash
# 1) usaha
curl -s -X POST http://localhost:3000/api/v1/businesses \
  -H 'Content-Type: application/json' \
  -d '{"name":"Warung Bu Sri","category":"kuliner","city":"Tegal","tone":"ramah"}'

# 2) upload foto produk -> ambil field "path"
curl -s -X POST http://localhost:3000/api/v1/uploads -F "file=@foto.jpg"

# 3) produk (photo_path dari langkah 2)
curl -s -X POST http://localhost:3000/api/v1/businesses/1/products \
  -H 'Content-Type: application/json' \
  -d '{"name":"Nasi Jamblang","price":15000,"photo_path":"uploads/<nama-file>.jpg"}'

# 4) jadwal 3 hari -> draf + poster SVG
curl -s -X POST http://localhost:3000/api/v1/businesses/1/schedule \
  -H 'Content-Type: application/json' \
  -d '{"days":3,"platform":"instagram","template_code":"promo-bold"}'

# 5) approve draf
curl -s -X POST http://localhost:3000/api/v1/posts/1/approve \
  -H 'Content-Type: application/json' -d '{"actor":"dashboard"}'

# 6) jadwalkan (waktu lampau supaya langsung diproses worker)
curl -s -X POST http://localhost:3000/api/v1/posts/1/schedule \
  -H 'Content-Type: application/json' \
  -d '{"scheduled_at":"2026-01-01T00:00:00Z","actor":"dashboard"}'
```

Harapan tiap langkah: HTTP 201/200 dengan `data` berisi objek. Approve kedua kali pada post yang sama harus HTTP 400 (`hanya draf yang bisa di-approve`).

## 3. Worker auto-post (terminal ketiga)

```bash
cd backend
go run ./cmd/worker
```

Harapan: log `dry-run publish post=1 platform=instagram image=../data/posters/post-1.svg` lalu `post 1 -> posted remote=dryrun-1`.

Verifikasi:

```bash
curl -s http://localhost:3000/api/v1/posts/1            # status posted, remote_post_id dryrun-1
curl -s http://localhost:3000/api/v1/posts/1/logs       # ai -> draft, dashboard draft->approved, dashboard approved->scheduled, system scheduled->posted
ls data/posters                                         # post-1.svg ... (foto produk tertanam sebagai data URI)
```

Uji jalur gagal (adapter belum ada):

```bash
SOCIAL_DRIVER=meta go run ./cmd/worker
```

Harapan: post yang jatuh tempo jadi `failed` dengan pesan `social driver "meta" belum diimplementasikan, pakai dry-run`.

## 4. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Buka `http://localhost:5173`. Harapan: form usaha -> tambah produk -> tombol "Buat jadwal 7 hari" memunculkan kartu draf berisi hook, caption, hashtag, dan gambar poster; tombol Approve lalu "Jadwalkan sekarang" mengubah status jadi `scheduled`; setelah worker jalan, status jadi `posted`.

`npm run lint` dan `npm run build` harus bersih.

## 5. Cek data langsung (opsional)

```bash
sqlite3 data/sellora.db "select id, status, scheduled_at, remote_post_id from content_posts;"
```

Kalau `sqlite3` tidak ada, cukup pakai endpoint `GET /api/v1/posts`.
