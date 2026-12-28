package service

import (
	"sync"
	"time"
)

// limiter = fixed-window per key di memori proses (OTP WA, inbound webhook).
// ponytail: cukup untuk 1 instance; pindah ke Redis kalau API di-scale.
type limiter struct {
	mu     sync.Mutex
	hits   map[string]*limitWindow
	limit  int
	window time.Duration
}

type limitWindow struct {
	count int
	reset time.Time
}

func newLimiter(limit int, window time.Duration) *limiter {
	return &limiter{hits: map[string]*limitWindow{}, limit: limit, window: window}
}

func (l *limiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	if len(l.hits) > 5000 {
		for k, w := range l.hits {
			if now.After(w.reset) {
				delete(l.hits, k)
			}
		}
	}
	w, ok := l.hits[key]
	if !ok || now.After(w.reset) {
		l.hits[key] = &limitWindow{count: 1, reset: now.Add(l.window)}
		return true
	}
	if w.count >= l.limit {
		return false
	}
	w.count++
	return true
}
