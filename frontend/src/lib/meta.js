// Mengatur judul + meta description + Open Graph untuk halaman publik (SPA).
// Crawler yang tidak menjalankan JS membaca versi HTML dari endpoint /umkm/:slug di backend.
function upsert(selector, attrs) {
  let el = document.head.querySelector(selector)
  if (!el) {
    el = document.createElement('meta')
    document.head.appendChild(el)
  }
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v))
}

export function setMeta({ title, description, image, url }) {
  document.title = title
  upsert('meta[name="description"]', { name: 'description', content: description })
  upsert('meta[property="og:title"]', { property: 'og:title', content: title })
  upsert('meta[property="og:description"]', { property: 'og:description', content: description })
  upsert('meta[property="og:type"]', { property: 'og:type', content: 'website' })
  if (url) upsert('meta[property="og:url"]', { property: 'og:url', content: url })
  if (image) {
    upsert('meta[property="og:image"]', { property: 'og:image', content: image })
    upsert('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' })
  }
}
