-- Template poster bawaan. Aman dijalankan berulang (INSERT OR IGNORE by code).
INSERT OR IGNORE INTO content_templates (code, name, layout, bg_color, text_color) VALUES
  ('promo-bold',  'Promo Bold',   'promo', '#4c1d95', '#ffffff'),
  ('menu-card',   'Menu Card',    'menu',  '#faf5ff', '#1f1235'),
  ('story-flash', 'Story Flash',  'story', '#111827', '#f9fafb'),
  ('minimal-clean', 'Minimal Clean', 'minimal', '#ffffff', '#111827'),
  ('bold-promo',    'Bold Promo',    'bold',    '#4c1d95', '#ffffff'),
  ('warm-culinary', 'Warm Culinary', 'warm',    '#7c2d12', '#fff7ed');
