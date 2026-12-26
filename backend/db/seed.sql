-- Template poster bawaan. Aman dijalankan berulang (INSERT OR IGNORE by code).
INSERT OR IGNORE INTO content_templates (code, name, layout, bg_color, text_color) VALUES
  ('promo-bold',  'Promo Bold',   'promo', '#4c1d95', '#ffffff'),
  ('menu-card',   'Menu Card',    'menu',  '#faf5ff', '#1f1235'),
  ('story-flash', 'Story Flash',  'story', '#111827', '#f9fafb'),
  ('minimal-clean', 'Minimal Clean', 'minimal', '#ffffff', '#111827'),
  ('bold-promo',    'Bold Promo',    'bold',    '#4c1d95', '#ffffff'),
  ('warm-culinary', 'Warm Culinary', 'warm',    '#7c2d12', '#fff7ed');

-- Provider AI bawaan. base_url kosong = pakai default dari kode.
INSERT OR IGNORE INTO ai_providers (code, name, base_url, default_model, priority, timeout_ms) VALUES
  ('gemini',     'Google Gemini',              'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-2.0-flash', 10, 30000),
  ('openrouter', 'OpenRouter',                 'https://openrouter.ai/api/v1', 'google/gemini-2.0-flash-001', 20, 30000),
  ('custom',     'Custom (OpenAI-compatible)', '', '', 30, 30000);

INSERT OR IGNORE INTO ai_routing_policies (task_type, model, temperature, max_tokens) VALUES
  ('WEEKLY_CALENDAR', '', 0.7, 4000),
  ('REGEN_SLOT',      '', 0.8, 1200),
  ('MENU_OCR',        '', 0.2, 800);

INSERT OR IGNORE INTO ai_settings (key, value) VALUES ('ai_mode', ''), ('monthly_quota', '');
