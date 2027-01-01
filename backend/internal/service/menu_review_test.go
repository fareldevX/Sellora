package service

import (
	"path/filepath"
	"testing"

	"sellora/api/internal/store"
)

func TestMenuReviewMockAndCatalogImport(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "menu.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	result, err := st.DB.Exec("INSERT INTO businesses(name) VALUES('Katalog uji')")
	if err != nil {
		t.Fatal(err)
	}
	business, err := result.LastInsertId()
	if err != nil {
		t.Fatal(err)
	}
	svc := &Service{Store: st}
	items, err := svc.ParseMenuImage("menu.jpg")
	if err != nil || len(items) == 0 {
		t.Fatalf("mock OCR: %v %v", items, err)
	}
	_, _, err = svc.ImportProductsCSVWithOptions(business, "nama,harga,deskripsi\nTeh,5000,Segar\nKopi,rusak,Test", true)
	if err == nil {
		t.Fatal("invalid price must fail")
	}
	products, skipped, err := svc.ImportProductsCSVWithOptions(business, "nama,harga,deskripsi\nTeh,5000,Segar\n TEH ,6000,Duplikat", true)
	if err != nil || len(products) != 1 || skipped != 1 {
		t.Fatalf("import: %v %d %v", products, skipped, err)
	}
}
