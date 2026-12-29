const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'
const TOKEN_KEY = 'sellora_token'

export const API_BASE = API

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) ?? ''
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

const ROLE_KEY = 'sellora_role'

export function getRole() {
  return localStorage.getItem(ROLE_KEY) ?? ''
}

export function setRole(role) {
  if (role) localStorage.setItem(ROLE_KEY, role)
  else localStorage.removeItem(ROLE_KEY)
}

export async function api(path, options = {}) {
  const token = getToken()
  const res = await fetch(API + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const error = new Error(body.message ?? `HTTP ${res.status}`)
    error.status = res.status
    throw error
  }
  return body.data
}

export async function uploadFile(file) {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(API + '/api/v1/admin/uploads', {
    method: 'POST',
    headers: { Authorization: `Bearer ${getToken()}` },
    body: form,
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.message ?? `HTTP ${res.status}`)
  return body.data
}

// URL publik untuk file di DATA_DIR: posters/ -> /posters, uploads/ -> /media.
export function mediaUrl(path) {
  if (!path) return ''
  if (path.startsWith('posters/')) return `${API}/posters/${path.slice('posters/'.length)}`
  return `${API}/media/${path.replace(/^uploads\//, '')}`
}

export function rupiah(value) {
  return 'Rp' + Number(value ?? 0).toLocaleString('id-ID')
}
