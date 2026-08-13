import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { normalizeEvent } from './event-normalizer.mjs'

function loadEnv() {
  try {
    const lines = readFileSync(resolve('.env'), 'utf8').split(/\r?\n/)
    for (const line of lines) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
      if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '')
    }
  } catch { /* .env is deliberately optional until setup */ }
}

loadEnv()
const PORT = Number(process.env.VOICE_PORT || 8787)
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
const MAX_BODY_BYTES = 15 * 1024 * 1024

const eventSchema = {
  type: 'object',
  properties: {
    transcript: { type: 'string' },
    title: { type: 'string' },
    location: { type: 'string' },
    date: { type: 'string', description: 'ISO date YYYY-MM-DD' },
    startTime: { type: 'string', description: '24-hour HH:MM' },
    endTime: { type: 'string', description: '24-hour HH:MM' },
    confidenceNote: { type: 'string' },
  },
  required: ['transcript', 'title', 'location', 'date', 'startTime', 'endTime', 'confidenceNote'],
}

function reply(response, status, data) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  })
  response.end(JSON.stringify(data))
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let size = 0
    const parts = []
    request.on('data', (part) => {
      size += part.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Recording is too large. Keep voice notes under about 90 seconds.'))
        request.destroy()
        return
      }
      parts.push(part)
    })
    request.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8'))) } catch { reject(new Error('Invalid request body.')) }
    })
    request.on('error', reject)
  })
}

function eventPrompt(today, timezone) {
  return `You are Tempo, an event-capture assistant. Listen carefully to the provided audio and extract exactly one calendar event. Return only the requested JSON.\n\nToday is ${today} in ${timezone}. First, make transcript a faithful transcription of the speech. Then extract the event. Preserve proper names exactly as spoken—do not change Rae to Ray or invent details. Remove generic words like “event” from the title, but keep meaningful words. Times MUST be strict 24-hour HH:MM strings: “4 to 5 PM” means startTime “16:00” and endTime “17:00”; apply a single stated AM/PM marker to both sides of a range. date MUST be YYYY-MM-DD; resolve “Saturday” to the upcoming Saturday. If an event field was not said, return an empty string. confidenceNote must be empty when all stated details are clear; otherwise give a short note describing only what needs confirmation.`
}

createServer(async (request, response) => {
  if (request.method === 'OPTIONS') return reply(response, 204, {})
  if (request.method === 'GET' && request.url === '/health') return reply(response, 200, { ok: true, configured: Boolean(process.env.GEMINI_API_KEY), model: MODEL })
  if (request.method !== 'POST' || request.url !== '/v1/voice-event') return reply(response, 404, { error: 'Not found.' })
  if (!process.env.GEMINI_API_KEY) return reply(response, 503, { error: 'Gemini is not configured. Add GEMINI_API_KEY to .env, then restart the voice server.' })

  try {
    const { audioBase64, mimeType, today, timezone } = await readJson(request)
    if (!audioBase64 || !mimeType) throw new Error('No audio recording was received.')
    const apiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [
          { text: eventPrompt(today, timezone) },
          { inlineData: { mimeType, data: audioBase64 } },
        ] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: eventSchema,
          temperature: 0,
        },
      }),
    })
    const payload = await apiResponse.json()
    if (!apiResponse.ok) throw new Error(payload?.error?.message || 'Gemini could not process the recording.')
    const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim()
    if (!text) throw new Error('Gemini returned an empty result. Please try a shorter recording.')
    const event = normalizeEvent(JSON.parse(text), today)
    reply(response, 200, { event })
  } catch (error) {
    reply(response, 400, { error: error.message || 'Voice processing failed.' })
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Tempo voice server listening at http://127.0.0.1:${PORT}`)
})
