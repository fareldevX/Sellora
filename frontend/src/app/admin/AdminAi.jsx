import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { btnGhost, btnPrimary, input } from '../../lib/ui.js'
import { Confirm, Panel, Spinner } from '../dashboard/shared.jsx'

const TABS = [
  { id: 'providers', label: 'Providers & Models' },
  { id: 'keys', label: 'API Key Vault' },
  { id: 'routing', label: 'Routing & Limits' },
]

const KEY_STATUS_STYLE = {
  ACTIVE: 'bg-emerald-100 text-emerald-800',
  COOLDOWN: 'bg-amber-100 text-amber-800',
  DISABLED: 'bg-slate-200 text-slate-600',
}

function ProviderCard({ provider, onSaved }) {
  const [form, setForm] = useState(provider)
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    try {
      const saved = await api(`/api/v1/super/ai/providers/${provider.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: form.name,
          base_url: form.base_url,
          default_model: form.default_model,
          is_enabled: Boolean(form.is_enabled),
          priority: Number(form.priority),
          timeout_ms: Number(form.timeout_ms),
        }),
      })
      toast(`Provider ${saved.code} disimpan`, 'success')
      onSaved(saved)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">{form.name || provider.code}</p>
          <p className="text-xs text-slate-500">kode: {provider.code}</p>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={Boolean(form.is_enabled)}
            onChange={(e) => setForm({ ...form, is_enabled: e.target.checked })}
          />
          Aktif
        </label>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-600">
          Nama
          <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Default model
          <input
            className={input}
            value={form.default_model}
            onChange={(e) => setForm({ ...form, default_model: e.target.value })}
          />
        </label>
        <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
          Base URL (OpenAI-compatible)
          <input
            className={input}
            value={form.base_url}
            placeholder="kosong = default bawaan kode"
            onChange={(e) => setForm({ ...form, base_url: e.target.value })}
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Priority (kecil = didahulukan)
          <input
            className={input}
            type="number"
            value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value })}
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Timeout (ms)
          <input
            className={input}
            type="number"
            value={form.timeout_ms}
            onChange={(e) => setForm({ ...form, timeout_ms: e.target.value })}
          />
        </label>
      </div>
      <button type="button" disabled={busy} onClick={save} className={`mt-2 ${btnPrimary}`}>
        {busy ? 'Menyimpan…' : 'Simpan provider'}
      </button>
    </div>
  )
}

function KeyRow({ item, onChanged }) {
  const [busy, setBusy] = useState('')
  const [askDelete, setAskDelete] = useState(false)

  async function call(path, method, label) {
    setBusy(label)
    try {
      await api(path, { method, body: method === 'DELETE' ? undefined : '{}' })
      toast(
        label === 'test' ? `Test key: ${item.masked_key} selesai` : `Key ${item.masked_key}: ${label} ok`,
        'success',
      )
      await onChanged()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <li className="rounded-xl border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">
            {item.label} <span className="font-mono text-xs text-slate-500">{item.masked_key}</span>
          </p>
          <p className="text-xs text-slate-500">
            {item.provider_code} · dibuat {item.created_by || 'admin'} · error {item.error_count}x
          </p>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${KEY_STATUS_STYLE[item.status] ?? 'bg-slate-100 text-slate-600'}`}
        >
          {item.status}
        </span>
      </div>
      {item.last_test_status && (
        <p className="mt-1 break-words text-xs text-slate-600">Test terakhir: {item.last_test_status}</p>
      )}
      {item.last_used_at && <p className="text-xs text-slate-500">Terakhir dipakai: {item.last_used_at}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => call(`/api/v1/super/ai/keys/${item.id}/test`, 'POST', 'test')}
          className={btnGhost}
        >
          {busy === 'test' ? 'Menguji…' : 'Test Key'}
        </button>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => call(`/api/v1/super/ai/keys/${item.id}/toggle`, 'POST', item.status === 'ACTIVE' ? 'nonaktif' : 'aktif')}
          className={btnGhost}
        >
          {item.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}
        </button>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => call(`/api/v1/super/ai/keys/${item.id}/reset-cooldown`, 'POST', 'reset cooldown')}
          className={btnGhost}
        >
          Reset Cooldown
        </button>
        <button type="button" onClick={() => setAskDelete(true)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-rose-600">
          Hapus
        </button>
      </div>
      <Confirm
        open={askDelete}
        title={`Hapus key ${item.label}?`}
        message="Key yang dihapus tidak bisa dikembalikan. Riwayat pemakaian di audit log tetap ada."
        confirmLabel="Hapus key"
        danger
        busy={Boolean(busy)}
        onCancel={() => setAskDelete(false)}
        onConfirm={async () => {
          setAskDelete(false)
          await call(`/api/v1/super/ai/keys/${item.id}`, 'DELETE', 'hapus')
        }}
      />
    </li>
  )
}

function RoutingRow({ policy, providers, onSaved }) {
  const [form, setForm] = useState({
    task_type: policy.task_type,
    primary_provider_id: String(policy.primary_provider_id || ''),
    fallback_provider_id: String(policy.fallback_provider_id || ''),
    model: policy.model || '',
    temperature: policy.temperature,
    max_tokens: policy.max_tokens,
    is_active: policy.is_active,
  })
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    try {
      const saved = await api('/api/v1/super/ai/routing', {
        method: 'PUT',
        body: JSON.stringify({
          ...form,
          primary_provider_id: Number(form.primary_provider_id || 0),
          fallback_provider_id: Number(form.fallback_provider_id || 0),
          temperature: Number(form.temperature),
          max_tokens: Number(form.max_tokens),
        }),
      })
      toast(`Routing ${saved.task_type} disimpan`, 'success')
      onSaved(saved)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const options = (
    <>
      <option value="">—</option>
      {providers.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name || p.code}
        </option>
      ))}
    </>
  )

  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-900">{form.task_type}</p>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={Boolean(form.is_active)}
            onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
          />
          Aktif
        </label>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-600">
          Provider utama
          <select
            className={input}
            value={form.primary_provider_id}
            onChange={(e) => setForm({ ...form, primary_provider_id: e.target.value })}
          >
            {options}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Provider fallback
          <select
            className={input}
            value={form.fallback_provider_id}
            onChange={(e) => setForm({ ...form, fallback_provider_id: e.target.value })}
          >
            {options}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Model (kosong = default provider)
          <input className={input} value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold text-slate-600">
            Temperature
            <input
              className={input}
              type="number"
              step="0.1"
              min="0"
              max="2"
              value={form.temperature}
              onChange={(e) => setForm({ ...form, temperature: e.target.value })}
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Max tokens
            <input
              className={input}
              type="number"
              value={form.max_tokens}
              onChange={(e) => setForm({ ...form, max_tokens: e.target.value })}
            />
          </label>
        </div>
      </div>
      <button type="button" disabled={busy} onClick={save} className={`mt-2 ${btnPrimary}`}>
        {busy ? 'Menyimpan…' : 'Simpan routing'}
      </button>
    </div>
  )
}

function AdminAi() {
  const [ov, setOv] = useState(null)
  const [tab, setTab] = useState('providers')
  const [loading, setLoading] = useState(true)
  const [newKey, setNewKey] = useState({ provider_id: '', label: '', secret: '' })
  const [adding, setAdding] = useState(false)
  const [settings, setSettings] = useState({ ai_mode: 'mock', monthly_quota: 30 })
  const [savingSettings, setSavingSettings] = useState(false)

  async function load() {
    const data = await api('/api/v1/super/ai/overview')
    setOv(data)
    setSettings({ ai_mode: data.settings.ai_mode, monthly_quota: data.settings.monthly_quota })
  }

  useEffect(() => {
    let alive = true
    api('/api/v1/super/ai/overview')
      .then((data) => {
        if (!alive) return
        setOv(data)
        setSettings({ ai_mode: data.settings.ai_mode, monthly_quota: data.settings.monthly_quota })
      })
      .catch((err) => alive && toast(err.message, 'error'))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  async function reload() {
    try {
      await load()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  async function addKey(event) {
    event.preventDefault()
    if (!newKey.provider_id || !newKey.secret.trim()) {
      toast('Pilih provider dan isi API key', 'error')
      return
    }
    setAdding(true)
    try {
      const saved = await api('/api/v1/super/ai/keys', {
        method: 'POST',
        body: JSON.stringify({
          provider_id: Number(newKey.provider_id),
          label: newKey.label,
          secret: newKey.secret.trim(),
        }),
      })
      toast(`Key ${saved.masked_key} ditambahkan`, 'success')
      setNewKey({ provider_id: newKey.provider_id, label: '', secret: '' })
      await reload()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setAdding(false)
    }
  }

  async function saveSettings() {
    setSavingSettings(true)
    try {
      const saved = await api('/api/v1/super/ai/settings', {
        method: 'PUT',
        body: JSON.stringify({ ai_mode: settings.ai_mode, monthly_quota: Number(settings.monthly_quota) }),
      })
      toast(`Mode AI: ${saved.ai_mode}, kuota ${saved.monthly_quota}/bulan`, 'success')
      await reload()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSavingSettings(false)
    }
  }

  if (loading || !ov) return <Spinner label="Memuat pengaturan AI…" />

  return (
    <div className="space-y-4">
      <Panel title="AI Settings & API Key Manager">
        <p className="text-xs text-slate-500">
          Atur provider, API key (terenkripsi AES-256-GCM), routing per jenis tugas, dan kuota bulanan UMKM. Key
          tidak pernah dikirim balik ke browser — hanya 4 karakter terakhir.
        </p>
        <p className="mt-1 text-xs text-slate-600">
          Mode aktif: <b>{ov.settings.ai_mode}</b> (env: {ov.settings.ai_mode_env}) · kuota {ov.settings.monthly_quota}
          /bulan (env: {ov.settings.monthly_quota_env}) · mock fallback {ov.settings.allow_mock_fallback ? 'aktif' : 'mati'} ·
          vault {ov.settings.vault_ready ? 'siap' : 'BELUM SIAP'}
        </p>
      </Panel>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
              tab === t.id ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'providers' && (
        <Panel title="Providers & Models">
          <div className="space-y-3">
            {ov.providers.map((p) => (
              <ProviderCard key={p.id} provider={p} onSaved={reload} />
            ))}
          </div>
        </Panel>
      )}

      {tab === 'keys' && (
        <div className="space-y-4">
          <Panel title="Tambah API key">
            <form onSubmit={addKey} className="grid gap-2 sm:grid-cols-3">
              <label className="text-xs font-semibold text-slate-600">
                Provider
                <select
                  className={input}
                  value={newKey.provider_id}
                  onChange={(e) => setNewKey({ ...newKey, provider_id: e.target.value })}
                >
                  <option value="">— pilih —</option>
                  {ov.providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name || p.code}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Label
                <input
                  className={input}
                  value={newKey.label}
                  placeholder="mis. Gemini utama"
                  onChange={(e) => setNewKey({ ...newKey, label: e.target.value })}
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Secret key
                <input
                  className={input}
                  type="password"
                  autoComplete="off"
                  value={newKey.secret}
                  placeholder="tempel API key di sini"
                  onChange={(e) => setNewKey({ ...newKey, secret: e.target.value })}
                />
              </label>
              <button disabled={adding} className={`sm:col-span-3 ${btnPrimary}`}>
                {adding ? 'Menyimpan…' : 'Simpan key (terenkripsi)'}
              </button>
            </form>
            <p className="text-xs text-slate-500">Secret dikirim sekali, dienkripsi AES-256-GCM di server.</p>
          </Panel>
          <Panel title={`API Key Vault (${ov.keys.length})`}>
            {ov.keys.length === 0 && <p className="text-sm text-slate-500">Belum ada key tersimpan.</p>}
            <ul className="space-y-2">
              {ov.keys.map((k) => (
                <KeyRow key={k.id} item={k} onChanged={reload} />
              ))}
            </ul>
          </Panel>
        </div>
      )}

      {tab === 'routing' && (
        <div className="space-y-4">
          <Panel title="AI_MODE & kuota default">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-600">
                Mode AI
                <select
                  className={input}
                  value={settings.ai_mode}
                  onChange={(e) => setSettings({ ...settings, ai_mode: e.target.value })}
                >
                  <option value="mock">mock (tanpa panggilan API)</option>
                  <option value="live">live (pakai provider & key di DB)</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Kuota generate AI bulanan per UMKM
                <input
                  className={input}
                  type="number"
                  min="1"
                  value={settings.monthly_quota}
                  onChange={(e) => setSettings({ ...settings, monthly_quota: e.target.value })}
                />
              </label>
            </div>
            <button type="button" disabled={savingSettings} onClick={saveSettings} className={`mt-2 ${btnPrimary}`}>
              {savingSettings ? 'Menyimpan…' : 'Simpan pengaturan'}
            </button>
          </Panel>
          <Panel title="Routing per task type">
            <div className="space-y-3">
              {ov.routing.map((r) => (
                <RoutingRow key={r.task_type} policy={r} providers={ov.providers} onSaved={reload} />
              ))}
            </div>
          </Panel>
        </div>
      )}
    </div>
  )
}

export default AdminAi
