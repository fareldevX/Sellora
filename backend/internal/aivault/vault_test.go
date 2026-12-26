package aivault

import (
	"strings"
	"testing"
)

func TestSealOpenRoundtrip(t *testing.T) {
	key := Key("rahasia-test")
	enc, err := Seal(key, "AIza-contoh-key-1234")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(enc, "AIza") {
		t.Fatal("ciphertext memuat plaintext")
	}
	got, err := Open(key, enc)
	if err != nil || got != "AIza-contoh-key-1234" {
		t.Fatalf("Open = %q, %v", got, err)
	}
	// nonce acak: dua Seal hasilnya beda
	enc2, _ := Seal(key, "AIza-contoh-key-1234")
	if enc == enc2 {
		t.Fatal("nonce tidak acak")
	}
	if _, err := Open(Key("secret-lain"), enc); err == nil {
		t.Fatal("secret beda seharusnya gagal")
	}
	// tamper ciphertext harus gagal
	bad := enc[:len(enc)-2] + "AA"
	if bad == enc {
		bad = enc[:len(enc)-2] + "BB"
	}
	if _, err := Open(key, bad); err == nil {
		t.Fatal("ciphertext diubah seharusnya gagal")
	}
}
