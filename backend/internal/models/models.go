// Package models berisi struct yang dipakai bersama API, service, dan worker.
package models

const (
	StatusDraft      = "draft"
	StatusApproved   = "approved"
	StatusScheduled  = "scheduled"
	StatusPublishing = "publishing"
	StatusPosted     = "posted"
	StatusFailed     = "failed"
	StatusArchived   = "archived"
)

// Status verifikasi usaha (RBAC: publik hanya lihat yang VERIFIED).
const (
	VerificationPending   = "pending"
	VerificationVerified  = "verified"
	VerificationRejected  = "rejected"
	VerificationSuspended = "suspended"
)

// Role pengguna.
const (
	RoleOwner      = "UMKM_OWNER"
	RoleSuperAdmin = "SUPER_ADMIN"
)

type AdminAuditLog struct {
	ID         int64  `json:"id"`
	AdminID    string `json:"admin_id"`
	Actor      string `json:"actor"`
	Action     string `json:"action"`
	TargetType string `json:"target_type"`
	TargetID   int64  `json:"target_id"`
	TargetName string `json:"target_name"`
	Note       string `json:"note"`
	CreatedAt  string `json:"created_at"`
}

type Business struct {
	ID                 int64  `json:"id"`
	Name               string `json:"name"`
	Category           string `json:"category"`
	City               string `json:"city"`
	Description        string `json:"description"`
	Tone               string `json:"tone"`
	WhatsApp           string `json:"whatsapp"`
	Slug               string `json:"slug"`
	Address            string `json:"address"`
	OpenHours          string `json:"open_hours"`
	BrandColor         string `json:"brand_color"`
	LogoPath           string `json:"logo_path"`
	LogoURL            string `json:"logo_url"`
	IsDirectoryVisible bool   `json:"is_directory_visible"`
	VerificationStatus string `json:"verification_status"`
	VerifiedAt         string `json:"verified_at"`
	VerifiedBy         string `json:"verified_by"`
	RejectionReason    string `json:"rejection_reason"`
	CreatedAt          string `json:"created_at"`
	UpdatedAt          string `json:"updated_at"`
}

type Product struct {
	ID          int64  `json:"id"`
	BusinessID  int64  `json:"business_id"`
	Name        string `json:"name"`
	Price       int    `json:"price"`
	Description string `json:"description"`
	PhotoPath   string `json:"photo_path"`
	ClearPhoto  bool   `json:"clear_photo,omitempty"`
	PhotoURL    string `json:"photo_url"`
	Available   bool   `json:"available"`
	// approved = tampil normal; need_review = menu kiriman WhatsApp yang belum ditinjau.
	ReviewStatus string `json:"review_status"`
	CreatedAt    string `json:"created_at"`
}

type Template struct {
	ID        int64  `json:"id"`
	Code      string `json:"code"`
	Name      string `json:"name"`
	Layout    string `json:"layout"`
	BgColor   string `json:"bg_color"`
	TextColor string `json:"text_color"`
}

type Post struct {
	ID                  int64  `json:"id"`
	BusinessID          int64  `json:"business_id"`
	ProductID           *int64 `json:"product_id"`
	TemplateID          *int64 `json:"template_id"`
	Platform            string `json:"platform"`
	Hook                string `json:"hook"`
	Caption             string `json:"caption"`
	Hashtags            string `json:"hashtags"`
	LocalMoment         string `json:"local_moment"`
	DayIndex            int    `json:"day_index"`
	PostTime            string `json:"post_time"`
	ContentType         string `json:"content_type"`
	VisualText          string `json:"visual_text"`
	ScheduledAt         string `json:"scheduled_at"`
	Status              string `json:"status"`
	PosterPath          string `json:"poster_path"`
	PosterURL           string `json:"poster_url"`
	RenderedPosterURL   string `json:"rendered_poster_url"`
	BadgeText           string `json:"badge_text"`
	RemotePostID        string `json:"remote_post_id"`
	ErrorMessage        string `json:"error_message"`
	Attempts            int    `json:"attempts"`
	MaxRetries          int    `json:"max_retries"`
	NextRetryAt         string `json:"next_retry_at"`
	PostedAt            string `json:"posted_at"`
	IdempotencyKey      string `json:"idempotency_key"`
	ShowOnDirectory     bool   `json:"show_on_directory"`
	HiddenFromDirectory bool   `json:"hidden_from_directory"`
	BusinessName        string `json:"business_name"`
	BusinessSlug        string `json:"business_slug"`
	CreatedAt           string `json:"created_at"`
	UpdatedAt           string `json:"updated_at"`
}

type SocialAccount struct {
	ID                int64  `json:"id"`
	BusinessID        int64  `json:"business_id"`
	Platform          string `json:"platform"`
	AccountHandle     string `json:"account_handle"`
	ExternalAccountID string `json:"external_account_id"`
	Status            string `json:"status"`
	TokenStatus       string `json:"token_status"`
	TokenExpiresAt    string `json:"token_expires_at"`
	CreatedAt         string `json:"created_at"`
	UpdatedAt         string `json:"updated_at"`
}

// PublishLog = satu baris social_publish_logs (riwayat percobaan kirim).
type PublishLog struct {
	ID                  int64  `json:"id"`
	PostID              int64  `json:"post_id"`
	BusinessID          int64  `json:"business_id"`
	Platform            string `json:"platform"`
	AttemptNo           int    `json:"attempt_no"`
	IdempotencyKey      string `json:"idempotency_key"`
	Status              string `json:"status"`
	RequestSummary      string `json:"request_summary"`
	ResponseCode        int    `json:"response_code"`
	ErrorMessage        string `json:"error_message"`
	PublishedExternalID string `json:"published_external_id"`
	CreatedAt           string `json:"created_at"`
}

type ApprovalLog struct {
	ID         int64  `json:"id"`
	PostID     int64  `json:"post_id"`
	Actor      string `json:"actor"`
	FromStatus string `json:"from_status"`
	ToStatus   string `json:"to_status"`
	Note       string `json:"note"`
	CreatedAt  string `json:"created_at"`
}
