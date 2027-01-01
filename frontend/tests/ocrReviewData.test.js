import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyOcrRows } from '../src/app/dashboard/ocrReviewData.js'

test('validates missing and invalid prices without coercing to zero', () => {
  const rows = classifyOcrRows([
    { name: '', price: '' }, { name: 'Teh', price: 'abc' },
    { name: 'Kopi', price: '0' }, { name: 'Nasi', price: '15000' },
  ], [])
  assert.deepEqual(rows.map(r => r.status), ['review', 'review', 'valid', 'valid'])
  assert.equal(rows[0].errors.length, 2)
})

test('marks normalized catalog and review duplicates until corrected', () => {
  const input = [{ name: '  Es  Teh ', price: '5000' }, { name: 'KOPI', price: '7000' }, { name: ' kopi ', price: '8000' }]
  assert.deepEqual(classifyOcrRows(input, [{ name: 'es teh' }]).map(r => r.status), ['duplicate', 'duplicate', 'duplicate'])
  input[2].name = 'Kopi susu'
  assert.deepEqual(classifyOcrRows(input, [{ name: 'es teh' }]).map(r => r.status), ['duplicate', 'valid', 'valid'])
})
