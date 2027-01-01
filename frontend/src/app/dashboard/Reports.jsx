import { useEffect, useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Link } from '../router.jsx'
import TaxReviewPanel from './TaxReviewPanel.jsx'
import MetricCards from './ui/MetricCards.jsx'
import {
  IconTrendUp, IconReceipt, IconBarChart, IconWallet, IconPackage,
  IconTaskAlt, IconCalendar, IconPayable, IconReceivable,
} from './ui/DashIcons.jsx'
import { useDashList } from './ui/useDashList.js'
import { DashListControls, DashListFooter, DashListEmpty } from './ui/DashListControls.jsx'
import { DashPanel, DashNote, DashSpinner, dashBtnPrimary, dashBtnGhost, dashBtnSecondary, dashInput } from './ui/DashPrimitives.jsx'

const base = '/api/v1/admin/bookkeeping'
const tabs = [
  ['profit', 'Laba rugi', 'Pendapatan dan beban', IconTrendUp],
  ['balance', 'Neraca', 'Aset, liabilitas, dan ekuitas', IconBarChart],
  ['cash', 'Arus kas', 'Kas masuk dan keluar', IconWallet],
  ['ledger', 'Buku besar', 'Mutasi per akun', IconReceipt],
  ['trial', 'Neraca saldo', 'Saldo debit dan kredit', IconTaskAlt],
  ['tax', 'Estimasi pajak', 'Tinjau estimasi pajak', IconCalendar],
]
const metricVisuals = {
  'Pendapatan bruto': [IconTrendUp, 'bg-sl-dawn text-sl-primary'],
  Retur: [IconReceivable, 'bg-sl-warning/25 text-sl-on-warning'],
  'HPP dan beban': [IconReceipt, 'bg-sl-agent/10 text-sl-agent'],
  'Laba bersih': [IconTaskAlt, 'bg-sl-success/10 text-sl-success'],
  Aset: [IconPackage, 'bg-sl-success/10 text-sl-success'],
  Liabilitas: [IconPayable, 'bg-sl-warning/25 text-sl-on-warning'],
  Ekuitas: [IconBarChart, 'bg-sl-agent/10 text-sl-agent'],
  'Laba kumulatif': [IconTrendUp, 'bg-sl-success/10 text-sl-success'],
  'Saldo awal': [IconWallet, 'bg-sl-agent/10 text-sl-agent'],
  'Kas masuk': [IconReceivable, 'bg-sl-success/10 text-sl-success'],
  'Kas keluar': [IconPayable, 'bg-sl-warning/25 text-sl-on-warning'],
  'Saldo akhir': [IconWallet, 'bg-sl-dawn text-sl-primary'],
  Debit: [IconReceivable, 'bg-sl-agent/10 text-sl-agent'],
  Kredit: [IconPayable, 'bg-sl-warning/25 text-sl-on-warning'],
}
const metricHints = {
  'Pendapatan bruto': 'Pendapatan sebelum retur',
  Retur: 'Pengurang pendapatan penjualan',
  'HPP dan beban': 'Biaya yang mengurangi laba',
  'Laba bersih': 'Hasil setelah retur dan beban',
  Aset: 'Nilai aset tercatat',
  Liabilitas: 'Kewajiban usaha tercatat',
  Ekuitas: 'Modal usaha tercatat',
  'Laba kumulatif': 'Akumulasi laba hingga akhir periode',
  'Saldo awal': 'Saldo pada awal periode',
  'Kas masuk': 'Penerimaan kas selama periode',
  'Kas keluar': 'Pengeluaran kas selama periode',
  'Saldo akhir': 'Saldo pada akhir periode',
  Debit: 'Total debit pada akun',
  Kredit: 'Total kredit pada akun',
}

function ReportSectionTitle({ icon: Icon, children }) {
  return <span className="inline-flex items-center gap-2.5">
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sl-dawn text-sl-primary">
      <Icon className="h-5 w-5" />
    </span>
    {children}
  </span>
}
const todayWIB = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const initialPeriod = () => { const today = todayWIB(); return { from: today.slice(0, 7) + '-01', to: today } }
const normal = (a, n) => ['liability', 'equity', 'revenue'].includes(a.type) ? -n : n
const typeLabels = { asset: 'Aset', liability: 'Liabilitas', equity: 'Ekuitas', revenue: 'Pendapatan', expense: 'Beban' }

function Metrics({ items }) {
  return <MetricCards items={items.map(([label, value, tone]) => {
    const [icon, iconTone] = metricVisuals[label] ?? [IconBarChart, 'bg-sl-dawn text-sl-primary']
    return { label, value, tone, icon, iconTone, hint: metricHints[label] }
  })} />
}

const rowText = row => row.search
const rowStatus = row => row.status
function ReportTable({ headings, rows, footer, searchable = false, rawRows, rowStatuses, options = [] }) {
  const entries = rows.map((cells, i) => ({ cells, index: i, search: (rawRows?.[i] ?? cells).map(v => typeof v === 'object' ? '' : String(v ?? '')).join(' '), status: rowStatuses?.[i] ?? '' }))
  const list = useDashList(entries, rowText, rowStatus, 12)
  const shown = searchable ? list.visible : entries
  return <div className="min-w-0 space-y-3">
    {searchable && <div className={options.length ? '' : 'sm:[&>div]:grid-cols-1'}>
      <DashListControls list={list} label="Cari laporan" placeholder="Akun, tanggal, atau jurnal" options={options} filterLabel="Jenis akun" variant="calendar" />
    </div>}
    {searchable && list.total === 0 && <DashListEmpty list={list}>Belum ada data untuk periode ini.</DashListEmpty>}
    <div className="overflow-x-auto rounded-sl-md border border-sl-border" tabIndex={0} role="region" aria-label="Tabel laporan">
    <table className="w-full text-left text-sl-label text-sl-on-surface">
      <thead className="bg-sl-neutral/70"><tr>{headings.map(h => <th key={h} scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-sl-border">{shown.length ? shown.map(({ cells, index }) => <tr key={index}>{cells.map((cell, j) => <td key={j} className="px-4 py-3 align-top tabular-nums">{cell}</td>)}</tr>) :
        !searchable && <tr><td colSpan={headings.length} className="px-4 py-6 text-sl-muted">Belum ada data untuk periode ini.</td></tr>}</tbody>
      {footer && <tfoot className="border-t border-sl-border bg-sl-neutral/50"><tr>{footer.map((cell, i) => <td key={i} className="px-4 py-3 font-semibold">{cell}</td>)}</tr></tfoot>}
    </table>
  </div>
    {searchable && footer && <p className="text-sl-label text-sl-muted">Total dan ekspor CSV mengikuti seluruh periode laporan.</p>}
    {searchable && list.total > 0 && <DashListFooter list={list} variant="calendar" plain />}
  </div>
}

// Export uses the same numbers and period as the visible report.
function downloadCSV(name, headers, rows) {
  const escape = value => {
    let s = String(value ?? '')
    if (typeof value === 'string' && /^[\s]*[=+@\-\t\r]/.test(s)) s = "'" + s
    return '"' + s.replaceAll('"', '""') + '"'
  }
  const csv = '\ufeff' + [headers, ...rows].map(row => row.map(escape).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function Reports({ bookkeeping, onChanged }) {
  const [period, setPeriod] = useState(initialPeriod)
  const [applied, setApplied] = useState(initialPeriod)
  const [tab, setTab] = useState('profit')
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [account, setAccount] = useState('')
  const [journal, setJournal] = useState(null)
  const [settings, setSettings] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let alive = true
    // Applied period and retry actions set loading before starting the request.
    api(`${base}/reports?from=${applied.from}&to=${applied.to}`)
      .then(data => { if (alive) { setReport(data); setAccount(old => old || String(data.accounts[0]?.id ?? '')) } })
      .catch(err => { if (alive) { setError(err.message); setReport(null) } })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [applied, revision])

  const a = report?.accounts ?? []
  const used = a.filter(x => x.opening || x.debit || x.credit)
  const selected = a.find(x => String(x.id) === account)
  const ledger = (report?.ledger ?? []).filter(x => String(x.account_id) === account)
  const journals = bookkeeping?.journals ?? []
  const openJournal = id => setJournal(journals.find(j => j.id === id) ?? { id })

  async function saveSettings(next) {
    if (saving) return
    setSaving(true)
    try {
      await api(base + '/settings', { method: 'POST', body: JSON.stringify(next) })
      setSettings(null)
      setRevision(x => x + 1)
      await onChanged?.()
      toast('Pengaturan laporan disimpan', 'success')
    } catch (err) { toast(err.message, 'error') }
    finally { setSaving(false) }
  }

  let headers = [], rows = [], footer
  if (report) {
    if (tab === 'profit') {
      headers = ['Komponen', 'Nominal']
      rows = [['Pendapatan bruto', report.revenue], ['Retur dan debit pendapatan', -report.returns], ['Harga pokok penjualan', -report.cogs], ['Beban lainnya', -report.expenses]]
      footer = ['Laba / rugi bersih', report.profit]
    } else if (tab === 'balance') {
      headers = ['Komponen', 'Nominal']
      rows = ['asset', 'liability', 'equity'].flatMap(type => [
        ...used.filter(x => x.type === type && x.closing !== 0).map(x => [typeLabels[type] + ' · ' + x.code + ' · ' + x.name, normal(x, x.closing)]),
        ['Total ' + typeLabels[type], type === 'asset' ? report.assets : type === 'liability' ? report.liabilities : report.equity],
      ])
      rows.push(['Laba / rugi kumulatif', report.accumulated_profit])
      footer = ['Selisih aset − liabilitas − ekuitas − laba', report.balance_difference]
    } else if (tab === 'cash') {
      headers = ['Tanggal', 'Jurnal', 'Klasifikasi', 'Masuk', 'Keluar']
      rows = report.cash_movements.map(m => [m.date, m.journal_id, ({ operating: 'Operasi', financing: 'Pendanaan', unclassified: 'Perlu klasifikasi' })[m.category], m.in, m.out])
      footer = ['Total', '', '', report.cash_in, report.cash_out]
    } else if (tab === 'ledger') {
      headers = ['Tanggal', 'Jurnal', 'Debit', 'Kredit', 'Saldo normal']
      rows = [['Saldo awal', '', 0, 0, normal(selected ?? {}, selected?.opening ?? 0)],
        ...ledger.map(l => [l.date, l.journal_id, l.debit, l.credit, normal(selected ?? {}, l.balance)])]
      footer = ['Saldo akhir', '', '', '', normal(selected ?? {}, selected?.closing ?? 0)]
    } else if (tab === 'trial') {
      headers = ['Akun', 'Jenis', 'Debit', 'Kredit']
      rows = used.map(x => [x.code + ' · ' + x.name, typeLabels[x.type], Math.max(0, x.closing), Math.max(0, -x.closing)])
      footer = ['Total', '', report.trial_debit, report.trial_credit]
    }
  }
  const displayRows = rows.map(row => row.map((cell, i) => {
    if ((tab === 'cash' || tab === 'ledger') && i === 1) return cell === '' ? '—' : <button type="button" className="text-sl-primary underline" onClick={() => openJournal(cell)}>#{cell}</button>
    const money = tab === 'cash' ? i >= 3 : tab === 'ledger' ? i >= 2 : tab === 'trial' ? i >= 2 : i === 1
    return money ? rupiah(cell) : cell
  }))
  const displayFooter = footer?.map(cell => typeof cell === 'number' ? rupiah(cell) : cell)

  return <div className="flex min-w-0 flex-col gap-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="font-sl-display text-sl-headline font-bold text-sl-on-surface">Laporan Keuangan</h1>
        <p className="text-sl-body text-sl-muted">Laporan dari jurnal yang sudah terkunci.</p></div>
      <Link href="/dashboard/ledger" className={dashBtnSecondary}>Transaksi &amp; Jurnal</Link>
    </header>
    <DashPanel title={<ReportSectionTitle icon={IconCalendar}>Periode laporan</ReportSectionTitle>} subtitle="Tanggal mengikuti kalender pembukuan WIB.">
      <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); setLoading(true); setError(''); setApplied({ ...period }) }}>
        <label className="min-w-0 flex-1">Dari<input type="date" required className={dashInput} value={period.from} max={period.to} onChange={e => setPeriod({ ...period, from: e.target.value })} /></label>
        <label className="min-w-0 flex-1">Sampai<input type="date" required className={dashInput} value={period.to} min={period.from} onChange={e => setPeriod({ ...period, to: e.target.value })} /></label>
        <button className={dashBtnPrimary}>Terapkan periode</button>
      </form>
    </DashPanel>
    <nav aria-label="Jenis laporan" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{tabs.map(([key, label, description, Icon]) =>
      <button key={key} type="button" aria-pressed={tab === key}
        className={`flex min-w-0 items-center gap-3 rounded-sl-md border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-sl-primary ${tab === key ? 'border-sl-primary/50 bg-sl-dawn/55' : 'border-sl-border bg-sl-surface hover:bg-sl-neutral/50'}`}
        onClick={() => { setTab(key); setJournal(null) }}>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sl-primary ${tab === key ? 'bg-sl-surface' : 'bg-sl-dawn'}`}><Icon className="h-5 w-5" /></span>
        <span><span className="block font-sl-display text-sl-label font-bold text-sl-on-surface">{label}</span>
          <span className="mt-0.5 block text-[12px] text-sl-muted">{description}</span></span>
      </button>)}</nav>
    {loading ? <DashSpinner label="Menghitung laporan…" /> : error ? <div><DashNote tone="error" text={error} /><button className={dashBtnGhost} onClick={() => { setLoading(true); setError(''); setRevision(x => x + 1) }}>Coba lagi</button></div> : report && <>
      {tab !== 'tax' && <p className="text-sl-label text-sl-muted">{tab === 'balance' || tab === 'trial' ? 'Posisi per ' + report.to : report.from + ' sampai ' + report.to}</p>}
      {tab === 'profit' && <Metrics items={[['Pendapatan bruto', report.revenue], ['Retur', report.returns], ['HPP dan beban', report.cogs + report.expenses], ['Laba bersih', report.profit, 'text-sl-success']]} />}
      {tab === 'balance' && <><Metrics items={[['Aset', report.assets], ['Liabilitas', report.liabilities], ['Ekuitas', report.equity], ['Laba kumulatif', report.accumulated_profit]]} />
        <DashNote tone={report.balance_difference ? 'error' : 'info'} text={report.balance_difference ? 'Neraca berselisih ' + rupiah(report.balance_difference) : 'Neraca seimbang.'} /></>}
      {tab === 'cash' && <><Metrics items={[['Saldo awal', report.cash_opening], ['Kas masuk', report.cash_in], ['Kas keluar', report.cash_out], ['Saldo akhir', report.cash_closing]]} />
        <p className="text-sl-label text-sl-muted">Arus kas dihitung dari perubahan bersih akun kas per jurnal. Transfer internal tidak dihitung. Klasifikasi mengikuti jenis transaksi, dengan penyesuaian ditandai untuk diperiksa.</p>
        <button className={dashBtnGhost} onClick={() => setSettings({ individual: report.individual, ids: a.filter(x => x.cash).map(x => x.id) })}>Atur akun kas</button></>}
      {tab === 'trial' && <DashNote tone={report.trial_debit === report.trial_credit ? 'info' : 'error'} text={report.trial_debit === report.trial_credit ? 'Neraca saldo seimbang.' : 'Total debit dan kredit berbeda.'} />}
      {tab === 'ledger' && <><label>Pilih akun<select className={dashInput} value={account} onChange={e => setAccount(e.target.value)}>{a.map(x => <option key={x.id} value={x.id}>{x.code} · {x.name}</option>)}</select></label>
        <Metrics items={[['Saldo awal', normal(selected ?? {}, selected?.opening ?? 0)], ['Debit', selected?.debit ?? 0], ['Kredit', selected?.credit ?? 0], ['Saldo akhir', normal(selected ?? {}, selected?.closing ?? 0)]]} /></>}
      {tab === 'tax' && <TaxReviewPanel key={report.to.slice(0,4)} year={Number(report.to.slice(0,4))} />}
      {tab !== 'tax' && <DashPanel title={<ReportSectionTitle icon={tabs.find(([key]) => key === tab)?.[3] ?? IconBarChart}>{tabs.find(([key]) => key === tab)?.[1]}</ReportSectionTitle>} action={<button className={dashBtnSecondary} onClick={() => downloadCSV(`${tab}-${report.from}-${report.to}`, headers, footer ? [...rows, footer] : rows)}>Ekspor CSV</button>}>
        <ReportTable headings={headers} rows={displayRows} rawRows={rows} footer={displayFooter} searchable
          rowStatuses={tab === 'trial' ? used.map(x => x.type) : undefined}
          options={tab === 'trial' ? Object.entries(typeLabels) : []} />
      </DashPanel>}
    </>}
    {settings && <DashPanel title={<ReportSectionTitle icon={IconWallet}>Akun kas dan bank</ReportSectionTitle>} subtitle="Pilih akun aset yang termasuk kas untuk laporan arus kas.">
      {a.filter(x => x.type === 'asset').map(x => <label key={x.id} className="flex items-center gap-2"><input type="checkbox" checked={settings.ids.includes(x.id)} onChange={e => setSettings({ ...settings, ids: e.target.checked ? [...settings.ids, x.id] : settings.ids.filter(id => id !== x.id) })} />{x.code} · {x.name}</label>)}
      <div className="flex flex-wrap gap-2"><button disabled={saving || !settings.ids.length} className={dashBtnPrimary} onClick={() => saveSettings({ is_orang_pribadi: settings.individual, cash_account_ids: settings.ids })}>Simpan akun kas</button><button className={dashBtnGhost} onClick={() => setSettings(null)}>Batal</button></div>
    </DashPanel>}
    {journal && <DashPanel title={<ReportSectionTitle icon={IconReceipt}>{'Jurnal sumber #' + journal.id}</ReportSectionTitle>} action={<button className={dashBtnGhost} onClick={() => setJournal(null)}>Tutup</button>}>
      {journal.lines ? <><p>{journal.title} · {journal.entry_date}</p><ReportTable headings={['Akun', 'Debit', 'Kredit']} rows={journal.lines.map(l => [l.account_code + ' · ' + l.account_name, rupiah(l.debit), rupiah(l.credit)])} /></> :
        <p>Detail belum tersedia. Buka <Link href="/dashboard/ledger" className="text-sl-primary underline">Transaksi &amp; Jurnal</Link> untuk memeriksa jurnal.</p>}
    </DashPanel>}
  </div>
}
