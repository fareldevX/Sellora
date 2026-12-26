// Package aivault enkripsi simetris (AES-256-GCM) untuk API key AI di database.
// Format tersimpan: base64(nonce || ciphertext+tag). Secret diambil dari env
// AI_VAULT_SECRET; kalau kosong dibuat file acak di DATA_DIR/.ai_vault_secret.
package aivault

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// Key menurunkan kunci 32 byte dari secret (panjang bebas).
func Key(secret string) []byte {
	sum := sha256.Sum256([]byte(secret))
	return sum[:]
}

// Seal mengenkripsi plaintext jadi base64(nonce|ct).
func Seal(key []byte, plain string) (string, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	out := gcm.Seal(nonce, nonce, []byte(plain), nil)
	return base64.StdEncoding.EncodeToString(out), nil
}

// Open mendekripsi hasil Seal. Gagal kalau secret beda / data diubah.
func Open(key []byte, enc string) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(strings.TrimSpace(enc))
	if err != nil {
		return "", errors.New("ciphertext bukan base64")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	if len(raw) < gcm.NonceSize() {
		return "", errors.New("ciphertext terlalu pendek")
	}
	nonce, ct := raw[:gcm.NonceSize()], raw[gcm.NonceSize():]
	plain, err := gcm.Open(nil, nonce, ct, nil)
	if err != nil {
		return "", errors.New("gagal dekripsi (secret beda atau data rusak)")
	}
	return string(plain), nil
}

// LoadSecret ambil secret dari env; kalau kosong pakai / buat file lokal.
// filePath ditulis balik supaya pemanggil bisa log lokasinya.
func LoadSecret(dataDir, fromEnv string) (secret, filePath string, err error) {
	if s := strings.TrimSpace(fromEnv); s != "" {
		return s, "", nil
	}
	path := filepath.Join(dataDir, ".ai_vault_secret")
	if b, err := os.ReadFile(path); err == nil && len(strings.TrimSpace(string(b))) >= 32 {
		return strings.TrimSpace(string(b)), path, nil
	}
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", "", fmt.Errorf("buat secret vault: %w", err)
	}
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		return "", "", err
	}
	secret = hex.EncodeToString(buf)
	if err := os.WriteFile(path, []byte(secret), 0o600); err != nil {
		return "", "", err
	}
	return secret, path, nil
}
