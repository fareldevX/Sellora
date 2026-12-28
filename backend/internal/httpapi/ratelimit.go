package httpapi

import (
	"sync"
	"time"
)

// rateLimiter = fixed-window per key di memori proses.
// ponytail: cukup untuk 1 instance API; pindah ke Redis kalau API di-scale.
type rateLimiter struct {
	mu     sync.Mutex
	hits   map[string]*rateWindow
	limit  int
	window time.Duration
}

type rateWindow struct {
	count int
	reset time.Time
}

func newRateLimiter(limit int, window time.Duration) *rateLimiter {
	return &rateLimiter{hits: map[string]*rateWindow{}, limit: limit, window: window}
}

// allow mencatat 1 percobaan; false kalau kuota window sudah habis.
func (r *rateLimiter) allow(key string) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	now := time.Now()
	if len(r.hits) > 5000 {
		for k, w := range r.hits {
			if now.After(w.reset) {
				delete(r.hits, k)
			}
		}
	}
	w, ok := r.hits[key]
	if !ok || now.After(w.reset) {
		r.hits[key] = &rateWindow{count: 1, reset: now.Add(r.window)}
		return true
	}
	if w.count >= r.limit {
		return false
	}
	w.count++
	return true
}

func (r *rateLimiter) reset(key string) {
	r.mu.Lock()
	delete(r.hits, key)
	r.mu.Unlock()
}
