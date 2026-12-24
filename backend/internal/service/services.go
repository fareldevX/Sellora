package service

import (
	"sellora/api/internal/ai"
	"sellora/api/internal/render"
	"sellora/api/internal/social"
)

// Service layer dipisah dari controller (httpapi) supaya gampang ditukar ke API asli:
//   - ContentGeneratorService = ai.Generator (mock / OpenAI / Gemini)
//   - PosterRendererService   = render.Renderer (renderer PNG lokal)
//   - SocialPublisherService  = social.Publisher (dry-run / Meta)
type (
	ContentGeneratorService = ai.Generator
	PosterRendererService   = render.Renderer
	SocialPublisherService  = social.Publisher
)
