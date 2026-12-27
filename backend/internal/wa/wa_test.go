package wa

import (
	"context"
	"testing"
)

func TestMockKirim(t *testing.T) {
	n := New(Config{Mode: "mock"})
	res, err := n.Send(context.Background(), Request{To: "6281234567890", Body: "halo"})
	if err != nil || res.MessageID == "" || res.ResponseCode != 200 {
		t.Fatalf("harus sukses, dapat %+v err=%v", res, err)
	}
	if _, err := n.Send(context.Background(), Request{To: ""}); err == nil {
		t.Fatal("nomor kosong harus error")
	}
}

func TestLiveGuardToken(t *testing.T) {
	n := New(Config{Mode: "live"})
	_, err := n.Send(context.Background(), Request{To: "6281234567890", Body: "halo"})
	e, ok := err.(*Error)
	if !ok || e.Code != 401 {
		t.Fatalf("harus Error 401, dapat %v", err)
	}
}
