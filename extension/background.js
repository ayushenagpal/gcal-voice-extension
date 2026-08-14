import { normalizeEvent } from './normalizer.js'

const DEFAULT_MODEL = 'gemini-2.5-flash'

function prompt(today, timezone) {
  return `You are Tempo, an event-capture assistant. Listen carefully to the provided audio and extract exactly one calendar event. Return only the requested JSON.\n\nToday is ${today} in ${timezone}. First, make transcript a faithful transcription of the speech. Then extract the event. Preserve proper names exactly as spoken—do not change Rae to Ray or invent details. Remove generic words like “event” from the title, but keep meaningful words. Times MUST be strict 24-hour HH:MM strings: “4 to 5 PM” means startTime “16:00” and endTime “17:00”; apply a single stated AM/PM marker to both sides of a range. date MUST be YYYY-MM-DD; resolve weekday names to the next occurrence. If an event field was not said, return an empty string. confidenceNote must be empty when all stated details are clear; otherwise give a short note describing only what needs confirmation.`
}

const responseSchema = {
  type: 'object',
  properties: {
    transcript: { type: 'string' }, title: { type: 'string' }, location: { type: 'string' }, date: { type: 'string' }, startTime: { type: 'string' }, endTime: { type: 'string' }, confidenceNote: { type: 'string' },
  },
  required: ['transcript', 'title', 'location', 'date', 'startTime', 'endTime', 'confidenceNote'],
}

async function settings() {
  const stored = await chrome.storage.local.get({ geminiApiKey: '', geminiModel: DEFAULT_MODEL })
  return { apiKey: stored.geminiApiKey.trim(), model: stored.geminiModel.trim() || DEFAULT_MODEL }
}

async function transcribe(message) {
  const { apiKey, model } = await settings()
  if (!apiKey) return { ok: false, code: 'not-configured', error: 'Add your Gemini API key in Tempo settings first.' }
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt(message.today, message.timezone) }, { inlineData: { mimeType: message.mimeType, data: message.audioBase64 } }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema, temperature: 0 },
    }),
  })
  const body = await response.json()
  if (!response.ok) {
    const messageText = body?.error?.message || 'Gemini could not process this recording.'
    const code = response.status === 401 || response.status === 403 ? 'key-rejected' : response.status === 429 ? 'rate-limited' : 'gemini-error'
    return { ok: false, code, error: messageText }
  }
  const text = body?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim()
  if (!text) return { ok: false, code: 'empty-response', error: 'Gemini returned an empty result. Try a shorter recording.' }
  try { return { ok: true, event: normalizeEvent(JSON.parse(text), message.today) } } catch { return { ok: false, code: 'invalid-response', error: 'Gemini returned an unreadable event. Please try again.' } }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'tempo-open-options') {
    chrome.runtime.openOptionsPage().then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }))
    return true
  }
  if (message?.type === 'tempo-status') {
    settings().then(({ apiKey, model }) => sendResponse({ ok: true, configured: Boolean(apiKey), model })).catch(() => sendResponse({ ok: false }))
    return true
  }
  if (message?.type === 'tempo-transcribe') {
    transcribe(message).then(sendResponse).catch(() => sendResponse({ ok: false, code: 'network', error: 'Tempo could not reach Gemini. Check your connection and try again.' }))
    return true
  }
})
