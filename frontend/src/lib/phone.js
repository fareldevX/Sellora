// Normalisasi nomor ke format E.164 tanpa "+" (mis. 0812-3456 -> 628123456).
// defaultCountryCode dipakai untuk nomor lokal (awalan 0 atau 8).
export function normalizePhoneE164(raw, defaultCountryCode = '62') {
  const cc = String(defaultCountryCode ?? '').replace(/\D/g, '') || '62'
  const text = String(raw ?? '').trim()
  const digits = text.replace(/\D/g, '')
  if (!digits) return ''
  if (text.startsWith('+')) return digits
  if (digits.startsWith('0')) return cc + digits.replace(/^0+/, '')
  if (digits.startsWith(cc)) return digits
  if (digits.startsWith('8')) return cc + digits
  return digits
}
