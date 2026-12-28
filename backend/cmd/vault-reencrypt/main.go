// Command vault-reencrypt: rotasi AI_VAULT_SECRET.
// Baca semua ai_api_keys.key_encrypted + social_accounts.token_encrypted,
// dekripsi dengan secret lama, enkripsi ulang dengan secret baru.
//
// Pakai:
//
//	go run ./cmd/vault-reencrypt -db ../data/sellora.db -old <secret-lama> -new <secret-baru>
//
// Setelah sukses: set AI_VAULT_SECRET=<secret-baru> di .env lalu restart API.
// Rotasi API key AI sendiri: hapus key lama di /admin/ai lalu tambah key baru
// (nilai key lama tidak bisa dipulihkan dari ciphertext tanpa secret lama).
package main

import (
	"database/sql"
	"flag"
	"fmt"
	"os"

	_ "modernc.org/sqlite"

	"sellora/api/internal/aivault"
)

func main() {
	dbPath := flag.String("db", "../data/sellora.db", "path database sqlite")
	oldSecret := flag.String("old", "", "secret vault lama")
	newSecret := flag.String("new", "", "secret vault baru")
	flag.Parse()
	if *oldSecret == "" || *newSecret == "" {
		fmt.Fprintln(os.Stderr, "wajib -old dan -new")
		os.Exit(2)
	}
	if *oldSecret == *newSecret {
		fmt.Fprintln(os.Stderr, "secret baru sama dengan yang lama")
		os.Exit(2)
	}

	db, err := sql.Open("sqlite", *dbPath)
	if err != nil {
		fatal(err)
	}
	defer db.Close()

	oldKey, newKey := aivault.Key(*oldSecret), aivault.Key(*newSecret)
	n := 0
	reenc := func(table, col string) error {
		rows, err := db.Query(fmt.Sprintf(`SELECT id, %s FROM %s WHERE %s != ''`, col, table, col))
		if err != nil {
			return err
		}
		type item struct {
			id  int64
			enc string
		}
		var items []item
		for rows.Next() {
			var it item
			if err := rows.Scan(&it.id, &it.enc); err != nil {
				rows.Close()
				return err
			}
			items = append(items, it)
		}
		rows.Close()
		for _, it := range items {
			plain, err := aivault.Open(oldKey, it.enc)
			if err != nil {
				return fmt.Errorf("%s#%d: %w", table, it.id, err)
			}
			enc, err := aivault.Seal(newKey, plain)
			if err != nil {
				return err
			}
			if _, err := db.Exec(fmt.Sprintf(`UPDATE %s SET %s = ? WHERE id = ?`, table, col), enc, it.id); err != nil {
				return err
			}
			n++
		}
		return nil
	}
	if err := reenc("ai_api_keys", "key_encrypted"); err != nil {
		fatal(err)
	}
	if err := reenc("social_accounts", "token_encrypted"); err != nil {
		fatal(err)
	}
	fmt.Printf("selesai: %d nilai dienkripsi ulang. Set AI_VAULT_SECRET ke secret baru lalu restart API.\n", n)
}

func fatal(err error) {
	fmt.Fprintln(os.Stderr, "gagal:", err)
	os.Exit(1)
}
