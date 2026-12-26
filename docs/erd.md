# ERD Sellora MVP

> Skema kanonik ada di `backend/db/schema.sql` dan otomatis dijalankan saat API/worker start.

```mermaid
erDiagram
  businesses ||--o{ products : punya
  businesses ||--o{ content_posts : punya
  businesses ||--o{ social_accounts : punya
  products   ||--o{ content_posts : dipakai
  content_templates ||--o{ content_posts : dipakai
  content_posts ||--o{ approval_logs : dicatat
  businesses ||--o{ admin_audit_logs : "target aksi admin"
  sessions }o--|| businesses : "pemilik (nullable untuk SUPER_ADMIN)"

  businesses {
    INTEGER id PK
    TEXT name
    TEXT category
    TEXT city
    TEXT description
    TEXT tone
    TEXT whatsapp
    TEXT address
    TEXT open_hours
    INTEGER is_directory_visible
    TEXT verification_status
    TEXT verified_at
    TEXT verified_by
    TEXT rejection_reason
    TEXT created_at
    TEXT updated_at
  }
  products {
    INTEGER id PK
    INTEGER business_id FK
    TEXT name
    INTEGER price
    TEXT description
    TEXT photo_path
    TEXT created_at
  }
  content_templates {
    INTEGER id PK
    TEXT code UK
    TEXT name
    TEXT layout
    TEXT bg_color
    TEXT text_color
  }
  content_posts {
    INTEGER id PK
    INTEGER business_id FK
    INTEGER product_id FK
    INTEGER template_id FK
    TEXT platform
    TEXT hook
    TEXT caption
    TEXT hashtags
    TEXT local_moment
    TEXT scheduled_at
    TEXT status
    TEXT poster_path
    TEXT remote_post_id
    TEXT error_message
    INTEGER show_on_directory
    INTEGER hidden_from_directory
  }
  sessions {
    TEXT token PK
    INTEGER business_id FK
    TEXT role
    TEXT actor_name
    TEXT created_at
  }
  admin_audit_logs {
    INTEGER id PK
    TEXT actor
    TEXT action
    TEXT target_type
    INTEGER target_id
    TEXT target_name
    TEXT note
    TEXT created_at
  }
  social_accounts {
    INTEGER id PK
    INTEGER business_id FK
    TEXT platform
    TEXT account_name
    TEXT external_id
    TEXT access_token
    TEXT token_expires_at
    TEXT status
  }
  approval_logs {
    INTEGER id PK
    INTEGER post_id FK
    TEXT actor
    TEXT from_status
    TEXT to_status
    TEXT note
    TEXT created_at
  }
```

## Catatan

- Semua timestamp teks RFC3339 UTC (`2026-12-23T10:00:00Z`) supaya perbandingan `scheduled_at <= now` cukup leksikografis di SQLite.
- `content_posts.status` dibatasi CHECK: `draft`, `approved`, `scheduled`, `posted`, `failed`.
- `social_accounts` unik per `(business_id, platform)`; token tidak pernah dikembalikan di respons API.
- `photo_path` dan `poster_path` relatif terhadap `DATA_DIR`; URL publik dibentuk dari `PUBLIC_BASE_URL + /media/<path>`.
- Tidak ada tabel `users` di MVP (satu operator per usaha); `approval_logs.actor` berupa teks bebas (`dashboard`, `whatsapp`, `system`).
