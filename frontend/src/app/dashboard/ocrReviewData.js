export const normalizeOcrName = value => String(value ?? '').trim().toLocaleLowerCase('id-ID').replace(/\s+/g, ' ')

export function classifyOcrRows(rows, products) {
  const catalog = new Set(products.map(p => normalizeOcrName(p.name)))
  const counts = new Map()
  rows.forEach(r => {
    const name = normalizeOcrName(r.name)
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
  })
  return rows.map(r => {
    const name = normalizeOcrName(r.name)
    const price = String(r.price ?? '').trim()
    const errors = []
    if (!name) errors.push('Nama wajib diisi.')
    if (!/^\d+$/.test(price) || !Number.isSafeInteger(Number(price))) errors.push('Harga harus berupa angka bulat yang valid.')
    const duplicate = !!name && (catalog.has(name) || counts.get(name) > 1)
    if (duplicate) errors.push('Nama sama dengan katalog atau hasil lain. Ubah nama atau hapus baris ini.')
    return { ...r, errors, status: duplicate ? 'duplicate' : errors.length ? 'review' : 'valid' }
  })
}
