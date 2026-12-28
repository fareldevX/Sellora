# Konflik & Perbedaan Kontrak: UI Revamp vs Backend Saat Ini

Sumber UI: `origin/feat/mvp-revamp` (`f6dde4b`, "feat(mvp): revamp UI/UX and core functionality").
Branch kerja: `feat/ui-revamp-ref` (di atas `60386ab` = remediasi audit keamanan 28 Dec 2026).

## Yang diambil

Semua perubahan hanya dari `frontend/` (46 file: halaman dashboard & publik, komponen `landing/`, `dashboard/ui/`, `global.css`, `landing.css`, `public/landing/*.jpg`, `package.json`/`package-lock.json` dengan dependensi baru `@fontsource/jetbrains-mono`, `@fontsource/plus-jakarta-sans`, `gsap`, `lenis`).

## Yang ditolak (tidak diambil)

Perubahan backend di branch revamp sengaja dibuang seluruhnya:

- `backend/internal/service/bookkeeping.go` (+1310), `bookkeeping_test.go`, `httpapi/bookkeeping_http_test.go` — fitur pembukuan baru.
- `backend/db/schema.sql` (+91 baris tabel bookkeeping) — tidak diambil; skema tetap dengan `sessions.expires_at` + index di `migrate.go`.
- `backend/internal/httpapi/admin_routes.go` (+147, route `/admin/bookkeeping/*`) — tidak diambil.
- `backend/internal/config/config.go` (+60) — tidak diambil; `APP_ENV`, `WA_APP_SECRET`, `CORS_ORIGINS` tetap.

Auth, RBAC, middleware, webhook signature WA, `validWASignature`, limiter, `/media` & `/posters` static route: semuanya tanpa perubahan (diff non-frontend = 0 baris).

## Konflik / perbedaan kontrak (yang perlu diputuskan)

### 1. Endpoint `/api/v1/admin/bookkeeping/*` belum ada di backend (11 endpoint, 404)

Dipanggil oleh UI baru:

- `GET  /admin/bookkeeping/state` — Dashboard (`Dashboard.jsx`), tiap refresh; hasil 404 ditelan (`catch(() => null)`), UI tetap jalan tapi Ledger/Reports kosong.
- `POST /admin/bookkeeping/pause` — tombol jeda asisten di Dashboard.
- `POST /admin/bookkeeping/demo` — tombol isi data demo di Ledger.
- `POST /admin/bookkeeping/mutations/import` — impor mutasi CSV (Ledger).
- `POST /admin/bookkeeping/sales/import` — impor penjualan CSV (Ledger).
- `POST /admin/bookkeeping/agent/run` — jalankan asisten pembukuan (Ledger).
- `PUT  /admin/bookkeeping/settings` — Laporan (`Reports.jsx`, simpan tarif pajak).
- `GET  /admin/bookkeeping/journals/:id/logs` — Approvals (log jurnal).
- `POST /admin/bookkeeping/journals/:id/approve` — Approvals.
- `POST /admin/bookkeeping/journals/:id/reject` — Approvals.

Efek: halaman render normal tanpa error JS, tapi semua aksi pembukuan akan 404 dan Ledger/Reports menampilkan state kosong. Untuk mengaktifkannya, backend bookkeeping (service + tabel di `schema.sql` + route di `admin_routes.go`) harus di-port terpisah dan di-review ulang karena menyentuh DB schema.

### 2. Produk/jurnal belum ada di API contract (data shape)

`Ledger.jsx`, `Reports.jsx`, `Approvals.jsx` mengharapkan `bookkeeping.state` berisi `journals[]` (dengan `status: draft|locked|posted`, `lines`, `logs`), `agent_logs[]`, `summary`, `top_recommendation`, `agent_paused`. Backend saat ini tidak punya objek itu; UI memakai fallback `{}` sehingga komponen tetap aman (`?? []`).

### 3. Menu/navigasi baru tanpa backend

Sidebar baru punya entri "Transaksi & Jurnal" (`/dashboard/ledger`), "Laporan" (`/dashboard/reports`), "Persetujuan" (`/dashboard/approvals`) — semuanya sisi UI; backend pendukungnya hanya `GET /admin/overview`, `/admin/posts`, `/admin/products` yang sudah ada. Approvals memakai `bookkeeping.journals` → kosong sampai backend bookkeeping ada.

### 4. URL gambar poster (DIBAWA, sudah diperbaiki)

`frontend/src/app/public/PublicBusiness.jsx` versi revamp mengembalikan `imagePath ? API_BASE + '/media/' + imagePath` padahal `poster_path` di API bernilai `posters/...`. Fix audit (C1) di re-apply: prefix `posters/` → `/posters/`, sisanya `/media/`. Bukti: halaman `/umkm/warung-bu-sri` memuat `http://localhost:3000/posters/post-2.png` (200) dan `.../media/uploads/seed-menu-*.png`.

### 5. Header keamanan & CSP (L3) vs aset baru

CSP backend hanya untuk HTML yang dirender Go (`/umkm/:slug`), SPA tetap di served Vite/static; font `@fontsource` dibundel jadi tidak butuh origin eksternal. Tidak ada konflik.

## Build & test (branch `feat/ui-revamp-ref`)

- `npm install` → 4 paket baru terpasang.
- `npx vite build` → ok (`index-CsZ4r3XG.js` 318 kB, css 25.6 kB, build 4.88s).
- `go build ./...`, `go test ./...` → semua ok (6 paket), tidak ada file backend berubah.
- Smoke test browser (API :3000, Vite :5173): landing baru, `/umkm`, `/umkm/warung-bu-sri`, dashboard (`/dashboard`, `/ledger`, `/calendar`, `/menus`, `/approvals`, `/reports`, `/profile`, `/accounts`) semua render; tidak ada console error; satu-satunya request gagal = `404 /api/v1/admin/bookkeeping/state` (sesuai poin 1).
