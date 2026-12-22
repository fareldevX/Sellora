# Sellora API

Backend API dasar Sellora menggunakan Go dan Fiber v2.

## Menjalankan

```powershell
Copy-Item .env.example .env
go mod tidy
go run .
```

Server berjalan di `http://localhost:3000` secara default.

## Endpoint awal

- `GET /` — metadata layanan
- `GET /health` — liveness check
- `GET /ready` — readiness check
- `GET /api/v1/health` — health check versi API

Konfigurasi tersedia melalui `HOST`, `PORT`, dan `CORS_ORIGINS`.
