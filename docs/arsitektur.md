# Arsitektur Sellora MVP

> Satu backend Go + satu frontend React, database SQLite, worker polling. Tanpa Docker, tanpa Redis.

## Peta folder

```
sellora/
├── README.md
├── docs/
│   ├── arsitektur.md            dokumen ini
│   ├── erd.md                   ERD + catatan tabel
│   └── checklist-verifikasi.md  langkah uji end-to-end
├── backend/
│   ├── api/main.go              entry server HTTP
│   ├── cmd/worker/main.go       entry worker auto-post
│   ├── db/schema.sql            skema SQL (di-embed ke biner)
│   ├── db/seed.sql              template poster bawaan
│   ├── internal/
│   │   ├── config/              pembacaan .env
│   │   ├── models/              struct JSON bersama
│   │   ├── store/               buka SQLite + migrasi
│   │   ├── ai/                  interface Generator + Mock
│   │   ├── render/              interface Renderer + Mock SVG
│   │   ├── social/              interface Publisher + DryRun
│   │   ├── service/             aturan bisnis + transisi status
│   │   └── httpapi/             router Fiber
│   └── .env.example
├── frontend/
│   ├── src/app/app.jsx          dashboard MVP
│   └── .env.example
└── data/                        dibuat otomatis: sellora.db, uploads/, posters/
```

## Keputusan stack

- **Backend Go + Fiber v2** (lanjutan kerangka awal repo).
- **SQLite via `modernc.org/sqlite`** (pure Go, tanpa CGO/gcc). Zero-install, cukup satu berkas `data/sellora.db`.
- **Antrean = tabel `content_posts`**: worker mempoll baris `status='scheduled'` yang `scheduled_at <= sekarang`. Tidak perlu Redis di MVP.
- **Renderer poster = SVG** yang menyusun teks + menempel foto asli produk (`<image>` data URI). Tidak generate ulang foto.
- **Adapter bisa ditukar** lewat env: `LLM_PROVIDER`, `MEDIA_PROVIDER`, `SOCIAL_DRIVER`. Nilai selain `mock`/`dry-run` mengembalikan error jelas, bukan diam-diam gagal.
- **Belum ada autentikasi** — dashboard dianggap satu operator per usaha. Tambah token/JWT saat sudah multi-tenant.

## Alur status konten

```
draft ──approve──▶ approved ──schedule──▶ scheduled ──worker──▶ posted
                                              └────────────────▶ failed
```

- Semua perpindahan dicatat di `approval_logs` (aktor, dari, ke, catatan, waktu).
- Transisi ilegal ditolak service dengan `ErrInvalid` (HTTP 400).

## Batas MVP (sengaja belum ada)

- Integrasi Meta Graph API asli (baru `dry-run`).
- LLM berbayar (baru `mock`; kunci API sudah disiapkan di `.env.example`).
- WhatsApp companion (fase berikutnya; semua aksi approval sudah berupa endpoint terpisah supaya mudah dipanggil bot).
- Upload CSV produk, multi-user, penjadwalan berulang.

## Jalur upgrade

1. **LLM asli** — isi `LLM_PROVIDER=openai-compatible` + `LLM_API_KEY`, implementasi `ai.New` tinggal memanggil endpoint chat completion.
2. **Poster asli** — ganti `render.Mock` dengan renderer HTML→PNG (Chrome headless) memakai kontrak `render.Renderer` yang sama.
3. **Auto-post asli** — implementasi `social.Publisher` untuk Instagram Graph API, lalu set `SOCIAL_DRIVER=meta`.
4. **Redis** — kalau jumlah post per menit sudah tinggi, ganti polling dengan queue; kontrak `service.PublishDue` tetap.
