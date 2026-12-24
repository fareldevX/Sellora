import { useCallback, useEffect, useState } from 'react'
import ContentCalendar from './ContentCalendar.jsx'

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

async function api(path, options = {}) {
  const res = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.message ?? `HTTP ${res.status}`)
  return body.data
}

const STATUS_STYLE = {
  draft: 'bg-slate-100 text-slate-700',
  approved: 'bg-amber-100 text-amber-800',
  scheduled: 'bg-blue-100 text-blue-800',
  posted: 'bg-emerald-100 text-emerald-800',
  failed: 'bg-rose-100 text-rose-800',
}

function App() {
  const [businesses, setBusinesses] = useState([])
  const [businessId, setBusinessId] = useState(0)
  const [posts, setPosts] = useState([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(null)

  const loadBusinesses = useCallback(async () => {
    const items = await api('/api/v1/businesses')
    setBusinesses(items)
    setBusinessId((current) => current || items[0]?.id || 0)
  }, [])

  const loadPosts = useCallback(async (id) => {
    const items = id ? await api(`/api/v1/posts?business_id=${id}`) : []
    setPosts(items)
  }, [])

  const extraPosts = posts.filter((post) => !post.day_index)

  useEffect(() => {
    let alive = true
    api('/api/v1/businesses')
      .then((items) => {
        if (!alive) return
        setBusinesses(items)
        setBusinessId((current) => current || items[0]?.id || 0)
      })
      .catch((err) => alive && setNote(err.message))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    let alive = true
    const request = businessId ? api(`/api/v1/posts?business_id=${businessId}`) : Promise.resolve([])
    request
      .then((items) => alive && setPosts(items))
      .catch((err) => alive && setNote(err.message))
    return () => {
      alive = false
    }
  }, [businessId])

  async function run(label, task) {
    setBusy(true)
    setNote('')
    try {
      await task()
      setNote(`${label} berhasil`)
    } catch (err) {
      setNote(`${label} gagal: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  const createBusiness = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    run('Buat usaha', async () => {
      const business = await api('/api/v1/businesses', {
        method: 'POST',
        body: JSON.stringify({
          name: form.get('name'),
          city: form.get('city'),
          tone: form.get('tone'),
        }),
      })
      event.target.reset()
      await loadBusinesses()
      setBusinessId(business.id)
    })
  }

  const createProduct = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    run('Tambah produk', async () => {
      await api(`/api/v1/businesses/${businessId}/products`, {
        method: 'POST',
        body: JSON.stringify({
          name: form.get('name'),
          price: Number(form.get('price') || 0),
        }),
      })
      event.target.reset()
    })
  }

  const generate = () =>
    run('Buat jadwal', async () => {
      await api(`/api/v1/businesses/${businessId}/schedule`, {
        method: 'POST',
        body: JSON.stringify({ days: 7 }),
      })
      await loadPosts(businessId)
    })

  const approve = (post) =>
    run(`Approve post ${post.id}`, async () => {
      await api(`/api/v1/posts/${post.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ actor: 'dashboard' }),
      })
      await loadPosts(businessId)
    })

  const scheduleNow = (post) =>
    run(`Jadwalkan post ${post.id}`, async () => {
      await api(`/api/v1/posts/${post.id}/schedule`, {
        method: 'POST',
        body: JSON.stringify({ actor: 'dashboard' }),
      })
      await loadPosts(businessId)
    })

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 text-left">
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-violet-600">Sellora</p>
        <h1 className="text-2xl font-bold text-slate-900">Dashboard konten UMKM</h1>
        <p className="text-sm text-slate-600">MVP: jadwal konten, poster mock, auto-post dry-run.</p>
      </header>

      {note && (
        <p className="mb-4 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700" role="status">
          {note}
        </p>
      )}

      <section className="mb-6 space-y-3 rounded-xl border border-slate-200 p-4">
        <h2 className="font-semibold text-slate-900">1. Usaha</h2>
        <form onSubmit={createBusiness} className="flex flex-wrap gap-2">
          <input name="name" required placeholder="Nama usaha" className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input name="city" placeholder="Kota" className="w-32 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <select name="tone" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="ramah">ramah</option>
            <option value="santai">santai</option>
            <option value="formal">formal</option>
          </select>
          <button disabled={busy} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            Simpan
          </button>
        </form>
        <select
          value={businessId}
          onChange={(event) => setBusinessId(Number(event.target.value))}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value={0}>— pilih usaha —</option>
          {businesses.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} {b.city ? `· ${b.city}` : ''}
            </option>
          ))}
        </select>
      </section>

      <section className="mb-6 space-y-3 rounded-xl border border-slate-200 p-4">
        <h2 className="font-semibold text-slate-900">2. Produk</h2>
        <form onSubmit={createProduct} className="flex flex-wrap gap-2">
          <input name="name" required placeholder="Nama produk" className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input name="price" type="number" min="0" placeholder="Harga" className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button disabled={busy || !businessId} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            Tambah
          </button>
        </form>
      </section>

      <section className="mb-6 space-y-3 rounded-xl border border-slate-200 p-4">
        <h2 className="font-semibold text-slate-900">3. Jadwal konten</h2>
        <button
          disabled={busy || !businessId}
          onClick={generate}
          className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Buat jadwal 7 hari
        </button>
        {posts.length > 0 && (
          <ContentCalendar
            posts={posts}
            busy={busy}
            onApprove={approve}
            onSchedule={scheduleNow}
            onOpen={setPreview}
          />
        )}
      </section>

      {preview && (
        <section className="mb-6 rounded-xl border border-violet-300 bg-violet-50 p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Detail poster #{preview.id}</h2>
            <button onClick={() => setPreview(null)} className="text-sm text-violet-700 underline">
              tutup
            </button>
          </div>
          <img src={preview.poster_url} alt={`Poster detail ${preview.id}`} className="mx-auto max-h-[80vh] w-full rounded-lg border border-slate-200 object-contain" />
          <p className="mt-2 text-xs text-slate-600">
            {preview.day_index ? `Hari ${preview.day_index} · ${preview.post_time} · ${preview.content_type}` : preview.platform}
          </p>
        </section>
      )}

      {/* Konten lama tanpa day_index tidak masuk kalender; tampilkan di antrean terpisah. */}
      {extraPosts.length > 0 && (
      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">4. Antrean konten ({extraPosts.length})</h2>
        {extraPosts.map((post) => (
          <article key={post.id} className="rounded-xl border border-slate-200 p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[post.status] ?? ''}`}>
                {post.status}
              </span>
              <span className="text-xs text-slate-500">
                #{post.id} · {post.platform}
                {post.local_moment ? ` · ${post.local_moment}` : ''}
              </span>
            </div>
            <p className="text-sm font-semibold text-slate-900">{post.hook}</p>
            <p className="mt-1 text-sm text-slate-600">{post.caption}</p>
            <p className="mt-1 text-xs text-violet-600">{post.hashtags}</p>
            {post.poster_url && (
              <img src={post.poster_url} alt={`Poster post ${post.id}`} className="mt-3 w-full rounded-lg border border-slate-200" />
            )}
            {post.error_message && <p className="mt-2 text-xs text-rose-600">{post.error_message}</p>}
            <div className="mt-3 flex gap-2">
              {post.status === 'draft' && (
                <button
                  disabled={busy}
                  onClick={() => approve(post)}
                  className="rounded-lg bg-amber-500 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Approve
                </button>
              )}
              {post.status === 'approved' && (
                <button
                  disabled={busy}
                  onClick={() => scheduleNow(post)}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Jadwalkan sekarang
                </button>
              )}
              {post.status === 'scheduled' && <span className="text-xs text-slate-500">Menunggu worker…</span>}
            </div>
          </article>
        ))}
      </section>
      )}
    </main>
  )
}

export default App
