package service

import "testing"

func TestNormalizePhoneID(t *testing.T) {
	cases := map[string]string{
		"0812-3456-7890": "6281234567890",
		"+62 812 3456 7890": "6281234567890",
		"6281234567890":     "6281234567890",
		"81234567890":       "6281234567890",
		"":                  "",
	}
	for in, want := range cases {
		if got := normalizePhoneID(in); got != want {
			t.Errorf("normalizePhoneID(%q) = %q, mau %q", in, got, want)
		}
	}
}

func TestNormalizePhoneE164(t *testing.T) {
	cases := []struct{ raw, cc, want string }{
		{"0800", "62", "62800"},
		{"0812 3456-7890", "62", "6281234567890"},
		{"+62 812-3456-7890", "62", "6281234567890"},
		{"62 812 3456 7890", "62", "6281234567890"},
		{"81234567890", "62", "6281234567890"},
		{"081234567890", "1", "181234567890"},
		{"", "62", ""},
		{"-", "62", ""},
	}
	for _, c := range cases {
		if got := normalizePhoneE164(c.raw, c.cc); got != c.want {
			t.Errorf("normalizePhoneE164(%q, %q) = %q, mau %q", c.raw, c.cc, got, c.want)
		}
	}
}

func TestParsePriceAndMenuName(t *testing.T) {
	if got := parsePrice("Nasi jamblang 15.000"); got != 15000 {
		t.Errorf("15.000 -> %d", got)
	}
	if got := parsePrice("Rp 20rb"); got != 20000 {
		t.Errorf("20rb -> %d", got)
	}
	if got := parsePrice("tanpa harga"); got != 0 {
		t.Errorf("tanpa harga -> %d", got)
	}
	if got := mediaProductName("Sate ayam\nharga 20.000"); got != "Sate ayam" {
		t.Errorf("nama menu -> %q", got)
	}
}
