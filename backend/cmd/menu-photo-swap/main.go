// menu-photo-swap: ganti foto menu dari manifest staging tanpa merusak relasi DB.
//
// Default dry-run (cuma laporan). Jalankan dengan -apply setelah foto asli
// ditaruh di folder staging. Foto lama TIDAK dihapus.
//
// Contoh:
//
//	go run ./cmd/menu-photo-swap -manifest ../docs/menu-foto-mapping.json
//	go run ./cmd/menu-photo-swap -manifest ../docs/menu-foto-mapping.json -apply
package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"

	"sellora/api/internal/config"
	"sellora/api/internal/service"
	"sellora/api/internal/store"
)

type item struct {
	ProductID        int64  `json:"product_id"`
	BusinessSlug     string `json:"business_slug"`
	Menu             string `json:"menu"`
	CurrentPhotoPath string `json:"current_photo_path"`
	NewFile          string `json:"new_file"`
	Status           string `json:"status"`
}

type manifest struct {
	Catatan string `json:"catatan"`
	Items   []item `json:"items"`
}

var allowedExt = map[string]bool{".jpg": true, ".jpeg": true, ".png": true, ".webp": true}

func main() {
	manifestPath := flag.String("manifest", "../docs/menu-foto-mapping.json", "path manifest JSON")
	stagingDir := flag.String("staging", "../data/menu-photos", "folder foto asli yang akan dipasang")
	apply := flag.Bool("apply", false, "benar-benar salin foto + update DB + re-render poster")
	flag.Parse()

	raw, err := os.ReadFile(*manifestPath)
	if err != nil {
		log.Fatalf("manifest tidak bisa dibaca: %v", err)
	}
	var m manifest
	if err := json.Unmarshal(raw, &m); err != nil {
		log.Fatalf("manifest JSON tidak valid: %v", err)
	}

	cfg := config.Load()
	st, err := store.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("database gagal dibuka: %v", err)
	}
	defer st.Close()
	svc := service.New(cfg, st, log.Default())
	ctx := context.Background()

	done, skipped, failed := 0, 0, 0
	for _, it := range m.Items {
		if strings.TrimSpace(it.NewFile) == "" {
			skipped++
			continue
		}
		ext := strings.ToLower(filepath.Ext(it.NewFile))
		if !allowedExt[ext] {
			fmt.Printf("SKIP #%d %s: ekstensi %s tidak didukung\n", it.ProductID, it.Menu, ext)
			failed++
			continue
		}
		src := it.NewFile
		if !filepath.IsAbs(src) {
			src = filepath.Join(*stagingDir, src)
		}
		data, err := os.ReadFile(src)
		if err != nil {
			fmt.Printf("GAGAL #%d %s: file baru tidak ada (%s)\n", it.ProductID, it.Menu, src)
			failed++
			continue
		}

		// Guard: pastikan baris DB masih cocok dengan manifest (relasi aman).
		var curPath, slug string
		err = st.DB.QueryRow(`SELECT p.photo_path, b.slug FROM products p JOIN businesses b ON b.id = p.business_id WHERE p.id = ?`, it.ProductID).Scan(&curPath, &slug)
		if err != nil {
			fmt.Printf("GAGAL #%d %s: produk tidak ada di DB\n", it.ProductID, it.Menu)
			failed++
			continue
		}
		if it.CurrentPhotoPath != "" && curPath != it.CurrentPhotoPath {
			fmt.Printf("GAGAL #%d %s: photo_path DB (%s) beda dengan manifest (%s)\n", it.ProductID, it.Menu, curPath, it.CurrentPhotoPath)
			failed++
			continue
		}
		if it.BusinessSlug != "" && slug != it.BusinessSlug {
			fmt.Printf("GAGAL #%d %s: business_slug DB (%s) beda dengan manifest (%s)\n", it.ProductID, it.Menu, slug, it.BusinessSlug)
			failed++
			continue
		}

		newRel := "uploads/menu-" + fmt.Sprint(it.ProductID) + "-" + randHex(4) + ext
		if !*apply {
			fmt.Printf("DRY-RUN #%d %s: %s -> %s (%d byte)\n", it.ProductID, it.Menu, curPath, newRel, len(data))
			done++
			continue
		}
		dst := filepath.Join(cfg.DataDir, filepath.FromSlash(newRel))
		if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
			fmt.Printf("GAGAL #%d %s: %v\n", it.ProductID, it.Menu, err)
			failed++
			continue
		}
		if err := os.WriteFile(dst, data, 0o644); err != nil {
			fmt.Printf("GAGAL #%d %s: %v\n", it.ProductID, it.Menu, err)
			failed++
			continue
		}
		if _, err := st.DB.Exec(`UPDATE products SET photo_path = ? WHERE id = ?`, newRel, it.ProductID); err != nil {
			fmt.Printf("GAGAL #%d %s: update DB: %v\n", it.ProductID, it.Menu, err)
			failed++
			continue
		}
		reRendered, err := rerenderPosts(ctx, svc, it.ProductID)
		if err != nil {
			fmt.Printf("PERINGATAN #%d %s: foto diganti, re-render poster gagal: %v\n", it.ProductID, it.Menu, err)
		}
		fmt.Printf("OK #%d %s: %s -> %s, poster di-render ulang: %d\n", it.ProductID, it.Menu, curPath, newRel, reRendered)
		done++
	}
	fmt.Printf("selesai: %d diproses, %d tanpa new_file, %d gagal (apply=%v)\n", done, skipped, failed, *apply)
	if failed > 0 {
		os.Exit(1)
	}
}

// rerenderPosts me-render ulang poster post yang belum posted dan memakai produk ini.
func rerenderPosts(ctx context.Context, svc *service.Service, productID int64) (int, error) {
	rows, err := svc.Store.DB.Query(`SELECT p.id, COALESCE(t.code,'') FROM content_posts p
		LEFT JOIN content_templates t ON t.id = p.template_id
		WHERE p.product_id = ? AND p.status <> 'posted' ORDER BY p.id`, productID)
	if err != nil {
		return 0, err
	}
	type target struct {
		id   int64
		code string
	}
	var targets []target
	for rows.Next() {
		var t target
		if err := rows.Scan(&t.id, &t.code); err != nil {
			rows.Close()
			return 0, err
		}
		targets = append(targets, t)
	}
	rows.Close()
	n := 0
	for _, t := range targets {
		if t.code == "" {
			continue
		}
		if _, err := svc.RenderPoster(ctx, t.id, t.code, "", "", "", "menu-photo-swap"); err != nil {
			return n, fmt.Errorf("post #%d: %w", t.id, err)
		}
		n++
	}
	return n, nil
}

func randHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
