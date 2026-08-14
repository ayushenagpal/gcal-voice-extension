import assert from 'node:assert/strict'

let handler
let stored = { geminiApiKey: 'test-key', geminiModel: 'gemini-2.5-flash' }
let capturedRequest
globalThis.chrome = { storage: { local: { get: async (defaults) => ({ ...defaults, ...stored }) } }, runtime: { openOptionsPage: async () => {}, onMessage: { addListener: (listener) => { handler = listener } } } }
globalThis.fetch = async (url, options) => {
  capturedRequest = { url, options: JSON.parse(options.body) }
  return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ transcript: 'dance 45 pm at Rae Dance Studio on Saturday', title: 'Dance', location: 'Rae Dance Studio', date: 'Saturday', startTime: '45 pm', endTime: '', confidenceNote: '' }) }] } }] }) }
}
await import(`./extension/background.js?test=${Date.now()}`)
assert.equal(typeof handler, 'function', 'service worker registers its message listener')
function send(message) { return new Promise((resolve) => { assert.equal(handler(message, {}, resolve), true) }) }
assert.deepEqual(await send({ type: 'tempo-status' }), { ok: true, configured: true, model: 'gemini-2.5-flash' })
assert.deepEqual(await send({ type: 'tempo-open-options' }), { ok: true })
const result = await send({ type: 'tempo-transcribe', audioBase64: 'ZHVtbXk=', mimeType: 'audio/webm;codecs=opus', today: '2026-08-12', timezone: 'America/Los_Angeles' })
assert.equal(result.ok, true)
assert.equal(result.event.startTime, '16:00')
assert.equal(result.event.endTime, '17:00')
assert.equal(result.event.date, '2026-08-15')
assert.match(capturedRequest.url, /generativelanguage\.googleapis\.com/)
assert.equal(capturedRequest.options.contents[0].parts[1].inlineData.mimeType, 'audio/webm;codecs=opus')
stored = { geminiApiKey: '', geminiModel: 'gemini-2.5-flash' }
assert.equal((await send({ type: 'tempo-transcribe', audioBase64: 'ZHVtbXk=', mimeType: 'audio/webm', today: '2026-08-12', timezone: 'America/Los_Angeles' })).code, 'not-configured')
console.log('Extension worker contract tests pass.')
