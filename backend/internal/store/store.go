// Package store membuka koneksi SQLite dan menjalankan skema.
package store

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"

	"sellora/api/db"
)

type Store struct {
	DB *sql.DB
}

func Open(path string) (*Store, error) {
	if dir := filepath.Dir(path); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return nil, fmt.Errorf("buat folder database: %w", err)
		}
	}

	dsn := fmt.Sprintf("file:%s?_pragma=foreign_keys(1)&_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)",
		filepath.ToSlash(path))

	conn, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("buka database: %w", err)
	}
	// SQLite hanya menerima satu penulis; batasi pool supaya tidak ada SQLITE_BUSY.
	conn.SetMaxOpenConns(1)

	if _, err := conn.Exec(db.Schema); err != nil {
		conn.Close()
		return nil, fmt.Errorf("jalankan skema: %w", err)
	}
	if err := migrate(conn, path); err != nil {
		conn.Close()
		return nil, fmt.Errorf("migrasi database: %w", err)
	}
	if _, err := conn.Exec(db.Seed); err != nil {
		conn.Close()
		return nil, fmt.Errorf("jalankan seed: %w", err)
	}

	return &Store{DB: conn}, nil
}

func (s *Store) Close() error { return s.DB.Close() }
