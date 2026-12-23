# Sellora

Asisten konten UMKM: jadwal konten mingguan dari AI, poster otomatis yang menempel foto asli produk, lalu auto-post ke media sosial setelah di-approval.

MVP jalan penuh tanpa API key berbayar dan tanpa Docker: AI, renderer poster, dan publisher punya adapter mock/dry-run yang bisa ditukar lewat env.

## Struktur

```
sellora/
├── docs/
│   ├── arsitektur.md            peta folder, keputusan stack, alur status
│   ├── erd.md                   ERD + catatan tabel
│   └── checklist-verifikasi.md  langkah uji end-to-end
├── backend/                     Go 1.22 + Fiber v2
│   ├── api/main.go              server HTTP
│   ├── cmd/worker/main.go       worker auto-post
│   ├── db/schema.sql, seed.sql  skema (di-embed ke biner) + template bawaan
│   ├── internal/ai              Generator + Mock
│   ├── internal/render          Renderer + Mock (SVG, foto produk ditempel)
│   ├── internal/social          Publisher + DryRun
│   ├── internal/service         aturan bisnis + transisi status
│   ├── internal/httpapi         router Fiber
│   └── .env.example
├── frontend/                    React 19 + Vite 8 + Tailwind CSS v4
│   ├── src/app/app.jsx          dashboard MVP
│   └── .env.example
└── data/                        dibuat otomatis: sellora.db, uploads/, posters/
```

## Prasyarat

- Go 1.22 atau lebih baru
- Node.js 20 atau lebih baru (Vite 8)
- npm

## Menjalankan

Backend (terminal 1):

```bash
cd backend
cp .env.example .env
go mod tidy
go run ./api
```

Worker auto-post (terminal 2):

```bash
cd backend
go run ./cmd/worker
```

Frontend (terminal 3):

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Buka `http://localhost:5173`, API di `http://localhost:3000`. Urutan uji lengkap ada di `docs/checklist-verifikasi.md`.

## Alur konten

```
draft ──approve──▶ approved ──schedule──▶ scheduled ──worker──▶ posted / failed
```

1. `POST /api/v1/businesses` — profil usaha
2. `POST /api/v1/uploads` + `POST /api/v1/businesses/:id/products` — produk dan foto asli
3. `POST /api/v1/businesses/:id/schedule` — AI bikin kalender (hari_ke, jam_posting, jenis_konten, hook, caption, hashtag, momen lokal, teks visual) + poster PNG dari foto asli produk. `scheduled_at` draf terisi otomatis dari slot rencana.
4. `POST /api/v1/posts/:id/approve` — setujui
5. `POST /api/v1/posts/:id/schedule` — jadwalkan; tanpa `scheduled_at` pakai slot rencana. Worker mengirim saat waktunya (`SOCIAL_DRIVER=dry-run`)

Endpoint pendukung:

- `POST /api/v1/businesses/:id/products/import` — body `{"csv":"nama,harga,deskripsi\n..."}` (koma atau titik koma)
- `POST /api/v1/ocr/menu` — multipart `file`, mock OCR/LLM vision selebaran menu (balasan `source: "mock"`)
- `POST /api/v1/businesses/:id/whatsapp/notify` — susun pesan pengingat WhatsApp (mock)
- `POST /api/v1/whatsapp/webhook` — body `{"from":"0812...","message":"1"}`; `1`/SETUJU → post terdekat di-approve lalu dijadwalkan, `2`/TOLAK → balasan tanpa ubah status

Semua perpindahan status tercatat di `approval_logs` dan bisa dibaca di `GET /api/v1/posts/:id/logs`.

## Environment backend

- `HOST`, `PORT`, `CORS_ORIGINS`, `PUBLIC_BASE_URL`
- `DATA_DIR`, `DB_PATH` — folder data runtime dan berkas SQLite
- `QUEUE_POLL_SECONDS` — interval polling worker
- `LLM_PROVIDER` (`mock`), `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`
- `MEDIA_PROVIDER` (`mock`), `SOCIAL_DRIVER` (`dry-run`), `AUTO_POST_DRY_RUN`
- `META_*`, `IG_ACCESS_TOKEN`, `FB_PAGE_ACCESS_TOKEN`, `FB_PAGE_ID` — disiapkan untuk fase integrasi Meta

## Frontend

- `npm run dev` — Vite dev server di `http://localhost:5173`
- `npm run build` — build produksi ke `dist/`
- `npm run preview` — pratinjau hasil build
- `npm run lint` — ESLint

Tailwind v4 lewat plugin Vite (`@tailwindcss/vite`), tanpa `tailwind.config.js`. Base URL API diatur lewat `VITE_API_URL`.

## Status MVP

Sudah ada: CRUD usaha + produk, upload foto, jadwal konten AI (mock), poster SVG (mock), transisi approval, worker auto-post (dry-run), dashboard.

Belum ada (sengaja): integrasi Meta Graph API asli, LLM berbayar, WhatsApp companion, autentikasi, upload CSV.
