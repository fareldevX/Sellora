# Sellora

Starter project Sellora: backend API Go + Fiber v2 dan frontend React + Vite + Tailwind CSS v4.
Keduanya masih berupa kerangka awal, belum ada fitur bisnis.

## Struktur

```
sellora/
├── backend/          API Go (Fiber v2)
│   ├── api/main.go   entry point, routing, graceful shutdown
│   ├── .env.example  contoh konfigurasi
│   └── README.md     dokumentasi backend
└── frontend/         React 19 + Vite 8 + Tailwind CSS v4
    ├── src/main.jsx  entry React
    ├── src/app/app.jsx  komponen App
    ├── src/styles/global.css  Tailwind + variabel tema
    └── README.md     dokumentasi frontend
```

## Prasyarat

- Go 1.22 atau lebih baru
- Node.js 20 atau lebih baru (Vite 8)
- npm

## Backend

```bash
cd backend
cp .env.example .env
go mod tidy
go run ./api
```

Server jalan di `http://localhost:3000`.

### Environment

- `HOST` — alamat bind, default `0.0.0.0`
- `PORT` — port, default `3000`
- `CORS_ORIGINS` — origin yang diizinkan, dipisah koma; `*` untuk development

### Endpoint

- `GET /` — metadata layanan
- `GET /health` — liveness check
- `GET /ready` — readiness check
- `GET /api/v1/health` — health check versi API

Format error konsisten: `{ "error": "<pesan status>", "message": "<detail>" }`.
Server menangani `SIGINT`/`SIGTERM` dengan graceful shutdown maksimal 10 detik.

## Frontend

```bash
cd frontend
npm install
npm run dev
```

Dev server jalan di `http://localhost:5173`, sudah cocok dengan `CORS_ORIGINS` bawaan backend.

### Skrip

- `npm run dev` — jalankan Vite dev server
- `npm run build` — build produksi ke `dist/`
- `npm run preview` — pratinjau hasil build
- `npm run lint` — jalankan ESLint

Tailwind v4 dipasang lewat plugin Vite (`@tailwindcss/vite`), tanpa `tailwind.config.js`.
Tema terang/gelap mengikuti `prefers-color-scheme` lewat variabel di `src/styles/global.css`.

## Status

Kerangka awal: hanya health check di backend dan halaman contoh di frontend.
Belum ada database, autentikasi, maupun endpoint domain.
