package store

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"sellora/api/db"
	"sellora/api/internal/aivault"
)

// migrate membangun ulang tabel bentuk lama supaya cocok dengan schema.sql
// terbaru (CHECK status baru + kolom retry/idempotency). ponytail: rebuild
// penuh tiap tabel, aman karena barisnya sedikit; pindah ke ALTER TABLE kalau
// tabel sudah besar.
func migrate(conn *sql.DB, dbPath string) error {
	// sessions dapat kolom expires_at (sesi login kedaluwarsa 7 hari).
	// Index dibuat di sini (bukan schema.sql) karena schema dijalankan sebelum
	// migrasi; DB lama belum punya kolom expires_at.
	if err := rebuild(conn, "sessions", "sessions_new", nil); err != nil {
		return err
	}
	if _, err := conn.Exec(`CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)`); err != nil {
		return err
	}
	// products dapat kolom review_status (menu dari WhatsApp masuk 'need_review').
	if err := rebuild(conn, "products", "products_new", nil); err != nil {
		return err
	}
	if err := rebuild(conn, "content_posts", "content_posts_new", nil); err != nil {
		return err
	}
	if err := rebuild(conn, "social_publish_logs", "social_publish_logs_new", nil); err != nil {
		return err
	}
	// Token medsos lama masih plaintext di kolom access_token → enkripsi.
	oldTokens := map[int64]string{}
	if cols, err := tableColumns(conn, "social_accounts"); err == nil {
		if _, hasOld := cols["access_token"]; hasOld {
			rows, err := conn.Query(`SELECT id, access_token FROM social_accounts WHERE access_token != ''`)
			if err != nil {
				return err
			}
			for rows.Next() {
				var id int64
				var tok string
				if err := rows.Scan(&id, &tok); err != nil {
					rows.Close()
					return err
				}
				oldTokens[id] = tok
			}
			rows.Close()
		}
	}
	rename := map[string]string{
		"account_name": "account_handle",
		"external_id":  "external_account_id",
	}
	if err := rebuild(conn, "social_accounts", "social_accounts_new", rename); err != nil {
		return err
	}
	if len(oldTokens) > 0 {
		secret, _, err := aivault.LoadSecret(filepath.Dir(dbPath), os.Getenv("AI_VAULT_SECRET"))
		if err != nil {
			return fmt.Errorf("secret vault: %w", err)
		}
		key := aivault.Key(secret)
		for id, tok := range oldTokens {
			enc, err := aivault.Seal(key, tok)
			if err != nil {
				return err
			}
			if _, err := conn.Exec(`UPDATE social_accounts SET token_encrypted = ? WHERE id = ?`, enc, id); err != nil {
				return err
			}
		}
	}
	return nil
}

func tableColumns(conn *sql.DB, table string) (map[string]bool, error) {
	rows, err := conn.Query(`SELECT name FROM pragma_table_info(?)`, table)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]bool{}
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		out[name] = true
	}
	return out, rows.Err()
}

// rebuild: kalau kolom tabel lama tidak sama persis dengan DDL terbaru, salin
// data ke tabel baru lalu ganti nama.
func rebuild(conn *sql.DB, table, tmp string, rename map[string]string) error {
	ddl := tableDDL(table)
	if ddl == "" {
		return fmt.Errorf("DDL %s tidak ditemukan di schema.sql", table)
	}
	want := ddlColumns(ddl)
	have, err := tableColumns(conn, table)
	if err != nil {
		return err
	}
	missing := false
	for _, c := range want {
		if !have[c] {
			missing = true
			break
		}
	}
	if !missing {
		return nil
	}

	// Kolom tujuan ← nama kolom lama (bisa di-rename).
	back := map[string]string{}
	for oldName, newName := range rename {
		back[newName] = oldName
	}
	var dest, src []string
	for _, c := range want {
		oldName := c
		if r, ok := back[c]; ok {
			oldName = r
		}
		if !have[oldName] {
			continue
		}
		dest = append(dest, c)
		if table == "social_accounts" && c == "status" {
			src = append(src, "CASE WHEN status = 'active' THEN 'connected' ELSE status END")
		} else {
			src = append(src, oldName)
		}
	}
	if len(dest) == 0 {
		return fmt.Errorf("tidak ada kolom yang bisa disalin untuk %s", table)
	}

	newDDL := strings.Replace(ddl, "CREATE TABLE IF NOT EXISTS "+table, "CREATE TABLE "+tmp, 1)
	// FK dimatikan sementara: DROP TABLE yang direferensi tabel lain ditolak SQLite.
	if _, err := conn.Exec(`PRAGMA foreign_keys=OFF`); err != nil {
		return err
	}
	defer conn.Exec(`PRAGMA foreign_keys=ON`)
	tx, err := conn.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(newDDL); err != nil {
		return fmt.Errorf("buat %s: %w", tmp, err)
	}
	q := fmt.Sprintf(`INSERT INTO %s (%s) SELECT %s FROM %s`,
		tmp, strings.Join(dest, ", "), strings.Join(src, ", "), table)
	if _, err := tx.Exec(q); err != nil {
		return fmt.Errorf("salin %s: %w", table, err)
	}
	if _, err := tx.Exec(`DROP TABLE ` + table); err != nil {
		return err
	}
	if _, err := tx.Exec(`ALTER TABLE ` + tmp + ` RENAME TO ` + table); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	// Index yang ikut ter-drop dibuat ulang oleh schema.sql (idempoten).
	_, err = conn.Exec(db.Schema)
	return err
}

func tableDDL(table string) string {
	marker := "CREATE TABLE IF NOT EXISTS " + table + " ("
	i := strings.Index(db.Schema, marker)
	if i < 0 {
		return ""
	}
	j := strings.Index(db.Schema[i:], "\n);")
	if j < 0 {
		return ""
	}
	return db.Schema[i : i+j+3]
}

func ddlColumns(ddl string) []string {
	var out []string
	for _, line := range strings.Split(ddl, "\n")[1:] {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "--") || strings.HasPrefix(line, "CHECK") ||
			strings.HasPrefix(line, "UNIQUE") || strings.HasPrefix(line, "FOREIGN") {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) < 2 {
			continue
		}
		out = append(out, strings.Trim(fields[0], "`\""))
	}
	return out
}
