import assert from 'node:assert/strict'
import { normalizeDate, normalizeEvent, normalizeTime } from './event-normalizer.mjs'
import * as extensionNormalizer from './extension/normalizer.js'

const today = '2026-08-12' // Wednesday
for (const [input, expected] of [['4 pm', '16:00'], ['12 AM', '00:00'], ['12:30 pm', '12:30'], ['09:05', '09:05'], ['25:00', '']]) assert.equal(normalizeTime(input), expected, input)

for (const transcript of ['dance event 4 to 5pm at Rae Dance Studio on Saturday', 'dance 4 5 PM at Rae Dance Studio Saturday', 'dance 45 pm at Rae Dance Studio on Saturday']) {
  const raw = { transcript, title: 'Dance', location: 'Rae Dance Studio', date: 'Saturday', startTime: '45 pm', endTime: '', confidenceNote: '' }
  const event = normalizeEvent(raw, today)
  assert.equal(event.startTime, '16:00', transcript)
  assert.equal(event.endTime, '17:00', transcript)
  assert.equal(event.date, '2026-08-15', transcript)
  assert.deepEqual(extensionNormalizer.normalizeEvent(raw, today), event, `extension parity: ${transcript}`)
}
assert.equal(normalizeDate('tomorrow', '', today), '2026-08-13')
assert.equal(normalizeDate('', 'lunch next monday', today), '2026-08-17')
assert.equal(normalizeEvent({ transcript: 'Team sync at 9 AM', title: 'Team sync', location: '', date: 'today', startTime: '09:00', endTime: '10:00', confidenceNote: '' }, today).date, today)
console.log('Event normalization tests pass.')
