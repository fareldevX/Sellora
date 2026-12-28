package service

import (
	"strings"
	"testing"
)

func TestPasswordHashBcryptAndLegacy(t *testing.T) {
	stored := hashPassword("rahasia123")
	if !strings.HasPrefix(stored, "bcrypt$") {
		t.Fatalf("hash baru harus bcrypt, dapat %q", stored[:10])
	}
	if !verifyPassword(stored, "rahasia123") || verifyPassword(stored, "salah") {
		t.Fatal("verifikasi bcrypt salah")
	}
	if needsRehash(stored) {
		t.Fatal("hash bcrypt tidak perlu rehash")
	}

	old := legacyHashPassword("rahasia123")
	if needsRehash(old) != true {
		t.Fatal("hash lama harus ditandai perlu rehash")
	}
	if !verifyPassword(old, "rahasia123") || verifyPassword(old, "salah") {
		t.Fatal("verifikasi hash lama salah")
	}
}
