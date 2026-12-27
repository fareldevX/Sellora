package social

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestMockValidasiKonten(t *testing.T) {
	m := &Mock{Latency: time.Millisecond}
	// caption kosong → 400
	if _, err := m.Publish(context.Background(), PublishRequest{Platform: "instagram", ImageURL: "http://x/y.png"}); err == nil {
		t.Fatal("caption kosong harus gagal")
	}
	// gambar tidak ada → 400
	if _, err := m.Publish(context.Background(), PublishRequest{Platform: "instagram", Caption: "halo", ImagePath: "/tidak/ada.png"}); err == nil {
		t.Fatal("tanpa gambar harus gagal")
	}
	// lengkap → sukses + external id unik per post
	dir := t.TempDir()
	img := filepath.Join(dir, "p.png")
	if err := os.WriteFile(img, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	res, err := m.Publish(context.Background(), PublishRequest{PostID: 7, Platform: "instagram", Caption: "halo", ImagePath: img})
	if err != nil {
		t.Fatalf("harus sukses: %v", err)
	}
	if res.ExternalID == "" || res.ResponseCode != 200 {
		t.Fatalf("hasil aneh: %+v", res)
	}
}

func TestMockForceFail(t *testing.T) {
	m := &Mock{Latency: time.Millisecond, ForceFailRate: 1}
	_, err := m.Publish(context.Background(), PublishRequest{PostID: 1, Platform: "instagram", Caption: "halo", ImageURL: "http://x/y.png"})
	var se *Error
	if !errors.As(err, &se) || se.Code != 503 {
		t.Fatalf("harus Error 503, dapat: %v", err)
	}
}

func TestMetaGuardToken(t *testing.T) {
	m := &MetaGraph{}
	// token kosong → 401
	_, err := m.Publish(context.Background(), PublishRequest{Platform: "instagram", Caption: "halo", ImageURL: "http://x/y.png"})
	var se *Error
	if !errors.As(err, &se) || se.Code != 401 {
		t.Fatalf("token kosong harus 401, dapat: %v", err)
	}
	// token kedaluwarsa → 401
	_, err = m.Publish(context.Background(), PublishRequest{
		Platform: "instagram", Caption: "halo", ImageURL: "http://x/y.png",
		AccessToken: "tok", ExternalID: "1784", TokenExpiresAt: "2020-01-01T00:00:00Z",
	})
	if !errors.As(err, &se) || se.Code != 401 {
		t.Fatalf("token kedaluwarsa harus 401, dapat: %v", err)
	}
}

func TestNewMemilihAdapter(t *testing.T) {
	if New(Config{Mode: "mock"}).Name() != "mock" {
		t.Fatal("mode mock harus Mock")
	}
	if New(Config{Mode: "meta"}).Name() != "meta" {
		t.Fatal("mode meta harus MetaGraph")
	}
	if New(Config{Mode: ""}).Name() != "mock" {
		t.Fatal("default harus Mock")
	}
}
