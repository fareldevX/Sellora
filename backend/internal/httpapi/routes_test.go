package httpapi

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"testing"
)

func TestValidWASignature(t *testing.T) {
	body := []byte(`{"from":"6281234567890","message":"1"}`)
	secret := "rahasia-app"
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(body)
	good := "sha256=" + hex.EncodeToString(mac.Sum(nil))

	if !validWASignature(body, good, secret) {
		t.Fatal("signature valid ditolak")
	}
	if validWASignature(body, good, "secret-lain") {
		t.Fatal("signature dengan secret salah diterima")
	}
	if validWASignature(body, "sha256=deadbeef", secret) {
		t.Fatal("signature palsu diterima")
	}
	if validWASignature(body, "", secret) {
		t.Fatal("header kosong diterima")
	}
	if validWASignature(body, good, "") {
		t.Fatal("secret kosong seharusnya gagal tertutup")
	}
	if validWASignature([]byte(`{"diam"}`), good, secret) {
		t.Fatal("body diubah tapi signature lama diterima")
	}
}

func TestRateLimiter(t *testing.T) {
	l := newRateLimiter(3, 1e9)
	for i := 0; i < 3; i++ {
		if !l.allow("a") {
			t.Fatalf("percobaan ke-%d ditolak", i+1)
		}
	}
	if l.allow("a") {
		t.Fatal("percobaan ke-4 seharusnya ditolak")
	}
	if !l.allow("b") {
		t.Fatal("key lain seharusnya tidak terpengaruh")
	}
	l.reset("a")
	if !l.allow("a") {
		t.Fatal("setelah reset harus boleh lagi")
	}
}
