const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

function pad(value) { return String(value).padStart(2, '0') }
function asDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? new Date(`${value}T12:00:00`) : new Date() }
function toDateString(date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` }

export function normalizeTime(value, meridiem = '') {
  const compact = String(value || '').toLowerCase().replace(/\./g, '').trim()
  const match = compact.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/)
  if (!match) return ''
  let hour = Number(match[1])
  const minute = Number(match[2] || 0)
  const period = match[3] || meridiem
  if (minute > 59 || hour > 23) return ''
  if (period) {
    if (hour < 1 || hour > 12) return ''
    if (period === 'pm' && hour !== 12) hour += 12
    if (period === 'am' && hour === 12) hour = 0
  }
  return `${pad(hour)}:${pad(minute)}`
}

function findSpokenRange(transcript) {
  const words = String(transcript || '').toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim()
  const standard = words.match(/\b(\d{1,2}(?::\d{2})?)\s*(am|pm)?\s*(?:to|until|through|[-–])\s*(\d{1,2}(?::\d{2})?)\s*(am|pm)?\b/)
  if (standard) {
    const period = standard[4] || standard[2] || ''
    return { start: normalizeTime(`${standard[1]} ${standard[2] || period}`), end: normalizeTime(`${standard[3]} ${standard[4] || period}`) }
  }
  // Speech models sometimes transcribe “4 to 5 PM” as “4 5 PM” or “45 PM”.
  const spaced = words.match(/\b([1-9]|1[0-2])\s+([1-9]|1[0-2])\s*(am|pm)\b/)
  if (spaced) return { start: normalizeTime(`${spaced[1]} ${spaced[3]}`), end: normalizeTime(`${spaced[2]} ${spaced[3]}`) }
  const collapsed = words.match(/\b([1-9])([1-9]|1[0-2])\s*(am|pm)\b/)
  if (collapsed) return { start: normalizeTime(`${collapsed[1]} ${collapsed[3]}`), end: normalizeTime(`${collapsed[2]} ${collapsed[3]}`) }
  return null
}

export function normalizeDate(value, transcript, today) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return value
  const words = `${value || ''} ${transcript || ''}`.toLowerCase()
  const base = asDate(today)
  if (/\btomorrow\b/.test(words)) { base.setDate(base.getDate() + 1); return toDateString(base) }
  const weekday = weekdays.find((day) => new RegExp(`\\b${day}\\b`).test(words))
  if (!weekday) return toDateString(base)
  const target = weekdays.indexOf(weekday)
  const offset = (target - base.getDay() + 7) % 7
  base.setDate(base.getDate() + offset)
  return toDateString(base)
}

export function normalizeEvent(raw, today) {
  const transcript = String(raw?.transcript || '').trim()
  const spokenRange = findSpokenRange(transcript)
  const rawPeriod = String(raw?.startTime || raw?.endTime || '').toLowerCase().match(/\b(am|pm)\b/)?.[1] || ''
  const startTime = spokenRange?.start || normalizeTime(raw?.startTime, rawPeriod)
  const endTime = spokenRange?.end || normalizeTime(raw?.endTime, rawPeriod)
  const notes = [String(raw?.confidenceNote || '').trim()]
  if (!startTime || !endTime) notes.push('Confirm the start and end time.')
  return {
    transcript,
    title: String(raw?.title || '').trim(),
    location: String(raw?.location || '').trim(),
    date: normalizeDate(raw?.date, transcript, today),
    startTime,
    endTime,
    confidenceNote: [...new Set(notes.filter(Boolean))].join(' '),
  }
}
