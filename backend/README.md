# Sellora API

Backend Sellora: Go 1.22 + Fiber v2, database SQLite, worker auto-post terpisah.

## Menjalankan

```bash
cp .env.example .env
go mod tidy
go run ./api        # server HTTP di http://localhost:3000
go run ./cmd/worker # worker auto-post (terminal lain)
```

## Endpoint

- `GET /`, `GET /health`, `GET /ready`, `GET /api/v1/health` — health check
- `GET /api/v1/templates` — template poster bawaan
- `POST /api/v1/businesses`, `GET /api/v1/businesses`, `GET /api/v1/businesses/:id`
- `POST /api/v1/businesses/:id/products`, `GET /api/v1/businesses/:id/products`
- `POST /api/v1/businesses/:id/social-accounts`
- `POST /api/v1/uploads` — multipart `file`, simpan ke `DATA_DIR/uploads`
- `POST /api/v1/businesses/:id/schedule` — `{days, platform, template_code}` -> draf + poster
- `GET /api/v1/posts?business_id=&status=`, `GET /api/v1/posts/:id`, `GET /api/v1/posts/:id/logs`
- `POST /api/v1/posts/:id/approve` — `{actor, note}`
- `POST /api/v1/posts/:id/schedule` — `{scheduled_at (RFC3339), actor, note}`
- `GET /media/*` — berkas `DATA_DIR` (upload + poster)

Format error: `{ "error": "<pesan status>", "message": "<detail>" }`.

## Konfigurasi

Semua lewat `.env` (lihat `.env.example`): server, `DATA_DIR`/`DB_PATH`, `QUEUE_POLL_SECONDS`,
`LLM_PROVIDER`, `MEDIA_PROVIDER`, `SOCIAL_DRIVER`, dan kredensial Meta untuk fase berikutnya.
