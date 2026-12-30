import { createRoot } from 'react-dom/client'
import '../src/styles/global.css'
import Approvals from '../src/app/dashboard/Approvals.jsx'

// Isolated presentation fixture. No application data is read or written.
const journals = Array.from({ length: 11 }, (_, i) => ({
  id: i + 1, title: 'Jurnal contoh ' + (i + 1), status: 'draft',
  entry_date: '2027-01-10', total_debit: 10000, total_credit: 10000,
  entry_count: 2, lines: [],
}))
createRoot(document.getElementById('root')).render(<Approvals journals={journals} posts={[]} onChanged={() => {}} />)

const pause = () => new Promise(resolve => setTimeout(resolve, 100))
const assert = (ok, message) => { if (!ok) throw new Error(message) }
async function check() {
  await pause(); await pause()
  const button = text => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === text)
  assert(document.querySelectorAll('article').length === 8, 'initial page size')
  button('Berikutnya').click(); await pause()
  assert(document.querySelectorAll('article').length === 3, 'second page')
  const search = document.querySelector('input[type=search]')
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  setter.call(search, 'contoh 11')
  search.dispatchEvent(new Event('input', { bubbles: true })); await pause()
  assert(document.querySelectorAll('article').length === 1, 'search resets page')
  button('Setujui').focus()
  button('Setujui').click(); await pause()
  const dialog = document.querySelector('[role=dialog]')
  assert(dialog && dialog.getAttribute('aria-modal') === 'true', 'confirmation dialog')
  assert(dialog.contains(document.activeElement), 'dialog focus')
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await pause()
  assert(!document.querySelector('[role=dialog]'), 'escape closes dialog')
  assert(document.activeElement === button('Setujui'), 'focus restored')
  assert(document.documentElement.scrollWidth <= window.innerWidth, 'no horizontal overflow')
}
check().then(() => { document.getElementById('test-result').textContent = 'PASS' })
  .catch(error => { document.getElementById('test-result').textContent = 'FAIL: ' + error.message })
