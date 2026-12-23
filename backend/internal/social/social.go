// Package social adalah adapter publikasi ke media sosial.
// MVP: dry-run (tidak mengirim apa pun, hanya mengembalikan id palsu).
package social

import (
	"context"
	"fmt"
	"log"
)

type PublishRequest struct {
	PostID      int64
	Platform    string
	Caption     string
	ImagePath   string
	AccessToken string
	ExternalID  string
}

type Publisher interface {
	Publish(ctx context.Context, req PublishRequest) (remoteID string, err error)
}

type DryRun struct {
	Logger *log.Logger
}

func (d DryRun) Publish(_ context.Context, req PublishRequest) (string, error) {
	if d.Logger != nil {
		d.Logger.Printf("dry-run publish post=%d platform=%s image=%s", req.PostID, req.Platform, req.ImagePath)
	}
	return fmt.Sprintf("dryrun-%d", req.PostID), nil
}

// New memilih adapter. "meta" belum diimplementasikan di MVP.
//
// ponytail: Graph API IG/FB butuh app review; tambah MetaPublisher saat token siap.
func New(driver string, logger *log.Logger) Publisher {
	if driver == "" || driver == "dry-run" {
		return DryRun{Logger: logger}
	}
	return unavailable{driver: driver}
}

type unavailable struct{ driver string }

func (u unavailable) Publish(context.Context, PublishRequest) (string, error) {
	return "", fmt.Errorf("social driver %q belum diimplementasikan, pakai dry-run", u.driver)
}
