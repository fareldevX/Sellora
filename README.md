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
- Direktori publik: `/` dan `/toko/warung-bu-sri`

## Halaman

Publik (tanpa login):

- `/` — landing + direktori UMKM aktif + promo tayang
- `/toko/:slug` — katalog menu tersedia + promo + tombol WhatsApp

Dashboard (butuh login, token disimpan di `localStorage`):

- `/dashboard` — ringkasan: total menu, draft menunggu review, jadwal hari ini, status koneksi medsos
- `/dashboard/profile` — nama usaha, kategori, area, tone of voice, brand color, logo, slug, toggle tampil di direktori
- `/dashboard/menus` — CRUD menu: nama, harga, deskripsi, foto asli, status tersedia/habis, tombol "Generate Ide dari Menu Ini"
- `/dashboard/calendar` — kalender 7 hari + filter status, edit hook/caption/jam, regenerate 1 slot, aksi approve/schedule/publish/reject
- `/dashboard/posters` — preview + render ulang poster (ganti template, badge, teks utama)
- `/dashboard/accounts` — akun IG/FB mode mock/dry-run + status token

## Alur konten

```
draft ──approve──▶ approved ──schedule──▶ scheduled ──worker──▶ posted / failed
  └─ reject ─▶ archived          (Publish Now dari approved/scheduled/failed → posted)
```

Validasi sebelum approve/schedule/publish: caption wajib, jam `HH:MM`, dan minimal 1 gambar (poster hasil render atau foto produk).

Saat `posted` (atau `show_on_directory` aktif), konten muncul di direktori publik dan halaman toko.

## API

Publik:

- `GET /api/v1/templates`
- `GET /api/v1/public/businesses` — usaha dengan `show_on_directory`
- `GET /api/v1/public/businesses/:slug` — profil + menu tersedia + promo tayang
- `GET /api/v1/public/feed?limit=12` — promo tayang lintas UMKM
- `POST /api/v1/whatsapp/webhook` — stub ditunda

Auth:

- `POST /api/v1/auth/login` — body `{"slug","password"}` → `{"token","business"}`
- `POST /api/v1/auth/logout`

Admin (header `Authorization: Bearer <token>`):

- `GET /api/v1/admin/overview`
- `GET|PUT /api/v1/admin/profile`
- `GET|POST /api/v1/admin/products`, `PUT|DELETE /api/v1/admin/products/:id`
- `POST /api/v1/admin/products/:id/ideas` — buat 1 draf dari menu
- `POST /api/v1/admin/products/import` — body `{"csv":"nama,harga,deskripsi\n..."}`
- `POST /api/v1/admin/ocr/menu` — multipart `file`, mock OCR (`source: "mock"`)
- `POST /api/v1/admin/schedule` — body `{"days":7,"platform":"instagram"}` → kalender + poster
- `GET /api/v1/admin/posts?status=`, `GET /api/v1/admin/posts/:id`, `GET /api/v1/admin/posts/:id/logs`
- `PUT /api/v1/admin/posts/:id` — edit hook/caption/hashtags/jam/teks poster/`show_on_directory`
- `POST /api/v1/admin/posts/:id/approve|schedule|publish|reject|regenerate|render`
- `GET|POST /api/v1/admin/social-accounts`, `DELETE /api/v1/admin/social-accounts/:id`
- `POST /api/v1/admin/uploads` — multipart `file`
- `POST /api/v1/admin/whatsapp/notify` — stub ditunda

Semua perpindahan status tercatat di `approval_logs`.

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

## Service layer

`backend/internal/service` memisahkan controller (`httpapi`) dari layanan yang bisa ditukar:

- `ContentGeneratorService` = `ai.Generator` (mock / OpenAI / Gemini)
- `PosterRendererService` = `render.Renderer` (PNG lokal, `golang.org/x/image`)
- `SocialPublisherService` = `social.Publisher` (dry-run / Meta)

## Bagian yang masih mock

- LLM (`LLM_PROVIDER=mock`): caption memakai template rotasi, belum panggil API asli
- Poster: teks overlay hanya di template (badge, nama toko, teks utama, hashtag); posisi teks belum bisa di-drag manual
- OCR menu: mock, belum LLM vision
- Publisher: dry-run, `remote_post_id` = `dryrun-<id>`, belum panggil Meta Graph API
- WhatsApp approval bot: endpoint ada tapi ditunda sesuai fokus Dashboard Admin
- Login: token sesi sederhana di tabel `sessions`, password `sha256$salt$hex` (ganti argon2/bcrypt sebelum produksi)

Cara uji end-to-end: `docs/checklist-verifikasi.md`.
