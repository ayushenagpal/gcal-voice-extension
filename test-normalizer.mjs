import assert from 'node:assert/strict'
import { normalizeEvent } from './event-normalizer.mjs'

const today = '2026-08-12' // Wednesday
const base = { title: 'Dance', location: 'Rae Dance Studio', date: 'Saturday', confidenceNote: '' }
for (const transcript of ['dance event 4 to 5pm at Rae Dance Studio on Saturday', 'dance 4 5 PM at Rae Dance Studio Saturday', 'dance 45 pm at Rae Dance Studio on Saturday']) {
  const event = normalizeEvent({ ...base, transcript, startTime: '45 pm', endTime: '' }, today)
  assert.equal(event.startTime, '16:00', transcript)
  assert.equal(event.endTime, '17:00', transcript)
  assert.equal(event.date, '2026-08-15', transcript)
}
console.log('Event time normalization passes.')
