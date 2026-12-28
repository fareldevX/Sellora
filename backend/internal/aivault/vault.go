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

// LoadSecret ambil secret dari env. Kalau kosong: pakai file di luar DATA_DIR
// (~/.hermes/secrets/sellora_ai_vault_secret); file lama di DATA_DIR masih
// dibaca sekali lalu dipindahkan supaya tidak ikut tersaji route statis.
func LoadSecret(dataDir, fromEnv string) (secret, filePath string, err error) {
	if s := strings.TrimSpace(fromEnv); s != "" {
		return s, "", nil
	}
	path := ""
	if home, herr := os.UserHomeDir(); herr == nil && home != "" {
		path = filepath.Join(home, ".hermes", "secrets", "sellora_ai_vault_secret")
		if b, err := os.ReadFile(path); err == nil && len(strings.TrimSpace(string(b))) >= 32 {
			return strings.TrimSpace(string(b)), path, nil
		}
	}
	legacy := filepath.Join(dataDir, ".ai_vault_secret")
	if b, err := os.ReadFile(legacy); err == nil && len(strings.TrimSpace(string(b))) >= 32 {
		sec := strings.TrimSpace(string(b))
		if path != "" {
			if werr := writeSecret(path, sec); werr == nil {
				_ = os.Remove(legacy)
				return sec, path, nil
			}
		}
		return sec, legacy, nil
	}
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", "", fmt.Errorf("buat secret vault: %w", err)
	}
	secret = hex.EncodeToString(buf)
	if path != "" {
		if err := writeSecret(path, secret); err == nil {
			return secret, path, nil
		}
	}
	// fallback terakhir: file di DATA_DIR (mis. HOME tidak bisa ditulis).
	if err := os.WriteFile(legacy, []byte(secret), 0o600); err != nil {
		return "", "", err
	}
	return secret, legacy, nil
}

func writeSecret(path, secret string) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	return os.WriteFile(path, []byte(secret), 0o600)
}
