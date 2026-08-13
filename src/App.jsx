import { useEffect, useRef, useState } from 'react'

const VOICE_SERVER = 'http://127.0.0.1:8787'

const fallbackEvent = {
  title: 'Dance',
  location: 'Ray Dance Studio',
  start: '4:00 PM',
  end: '5:00 PM',
  dateLabel: 'Today',
  date: new Date(),
}

function dateAt(date, time) {
  const match = time.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i)
  if (!match) return new Date(date)
  let hours = Number(match[1])
  const minutes = Number(match[2] || 0)
  const meridiem = match[3]?.toLowerCase()
  if (meridiem === 'pm' && hours !== 12) hours += 12
  if (meridiem === 'am' && hours === 12) hours = 0
  const output = new Date(date)
  output.setHours(hours, minutes, 0, 0)
  return output
}

function formatTime(date) {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date)
}

function parseEvent(text) {
  const cleaned = text.replace(/[.?!]/g, '').trim()
  const now = new Date()
  const eventDate = new Date(now)
  let dateLabel = 'Today'

  if (/tomorrow/i.test(cleaned)) {
    eventDate.setDate(eventDate.getDate() + 1)
    dateLabel = 'Tomorrow'
  }

  const timeRange = cleaned.match(/(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?)\s*(?:to|until|[-–])\s*(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?)/i)
  const endMeridiem = timeRange?.[2]?.match(/(a\.?m\.?|p\.?m\.?)/i)?.[1]
  let startRaw = timeRange?.[1] || '4:00 pm'
  if (endMeridiem && !/(a\.?m\.?|p\.?m\.?)/i.test(startRaw)) startRaw += ` ${endMeridiem}`
  startRaw = startRaw.replace(/\./g, '')
  const endRaw = timeRange?.[2]?.replace(/\./g, '') || '5:00 pm'
  const startDate = dateAt(eventDate, startRaw)
  const endDate = dateAt(eventDate, endRaw)

  const details = cleaned
    .replace(/^(?:create|add|schedule|put)\s+(?:something like\s+)?(?:a|an)?\s*/i, '')
    .replace(timeRange?.[0] || '', '')
    .replace(/\s+(?:today|tomorrow)\b/i, '')
    .trim()
  const locationMatch = details.match(/\bat\s+(.+)$/i)
  const title = (details.replace(/\s+at\s+.*$/i, '') || 'New event')
    .replace(/\b(event|appointment)\b/gi, '')
    .trim()

  return {
    title: title.charAt(0).toUpperCase() + title.slice(1),
    location: locationMatch?.[1]?.trim() || '',
    start: formatTime(startDate),
    end: formatTime(endDate),
    dateLabel,
    date: eventDate,
    startDate,
    endDate,
  }
}

function pad(value) { return String(value).padStart(2, '0') }
function googleDate(date) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`
}

function MicIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v4M8.5 21h7" /></svg>
}
function CalendarIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="15" rx="2" /><path d="M7.5 3v5M16.5 3v5M3.5 10h17" /></svg>
}
function PinIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10.5c0 5.5-8 10.5-8 10.5S4 16 4 10.5a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10.5" r="2.5" /></svg>
}

export default function App() {
  const [state, setState] = useState('idle')
  const [transcript, setTranscript] = useState('')
  const [event, setEvent] = useState(null)
  const [voiceError, setVoiceError] = useState('')
  const recorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), [])

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result).split(',')[1])
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  }

  function toInputDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }

  function stopStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }

  function eventFromGemini(result) {
    const date = result.date ? new Date(`${result.date}T00:00:00`) : new Date()
    const startDate = dateAt(date, result.startTime || '09:00')
    const endDate = dateAt(date, result.endTime || '10:00')
    return { title: result.title || 'New event', location: result.location || '', dateLabel: result.date === toInputDate(new Date()) ? 'Today' : result.date || 'Choose a date', date, startDate, endDate, start: formatTime(startDate), end: formatTime(endDate) }
  }

  async function listen() {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop()
      setState('processing')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setVoiceError('This browser cannot record audio. Use current Chrome, then try again.')
      setState('error')
      return
    }
    setVoiceError('')
    setTranscript('')
    setEvent(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      streamRef.current = stream
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : ''
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      recorderRef.current = recorder
      chunksRef.current = []
      recorder.ondataavailable = (recorded) => { if (recorded.data.size) chunksRef.current.push(recorded.data) }
      recorder.onerror = () => { stopStream(); setVoiceError('The recorder stopped unexpectedly. Try again.'); setState('error') }
      recorder.onstop = async () => {
        stopStream()
        try {
          const audio = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
          if (audio.size < 1200) throw new Error('That recording was too short. Try holding the mic a little longer.')
          const response = await fetch(`${VOICE_SERVER}/v1/voice-event`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audioBase64: await blobToBase64(audio), mimeType: audio.type, today: toInputDate(new Date()), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }) })
          const payload = await response.json()
          if (!response.ok) throw new Error(payload.error || 'Voice processing failed.')
          setTranscript(payload.event.transcript || '')
          setEvent(eventFromGemini(payload.event))
          setState('ready')
        } catch (error) {
          setVoiceError(error.message || 'Voice processing failed.')
          setState('error')
        }
      }
      recorder.start()
      setState('listening')
    } catch (error) {
      setVoiceError(error.name === 'NotAllowedError' ? 'Microphone access is blocked. Allow it in Chrome, then try again.' : 'I could not start the microphone.')
      setState('error')
      stopStream()
    }
  }

  function addToCalendar() {
    if (!event) return
    const start = event.startDate || dateAt(event.date, event.start)
    const end = event.endDate || dateAt(event.date, event.end)
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: event.title,
      dates: `${googleDate(start)}/${googleDate(end)}`,
      location: event.location,
    })
    window.open(`https://calendar.google.com/calendar/render?${params}`, '_blank', 'noopener,noreferrer')
    setState('saved')
  }

  const isListening = state === 'listening'
  const isReady = state === 'ready' || state === 'saved'

  return (
    <main className={`app ${isListening ? 'is-listening' : ''}`}>
      <div className="halo halo-one" />
      <div className="halo halo-two" />
      <nav>
        <a className="brand" href="/" aria-label="Tempo home"><span className="brand-mark">t</span>tempo</a>
        <span className="status"><i /> voice calendar</span>
      </nav>

      <section className="hero" aria-live="polite">
        <p className="eyebrow">calendar, without the taps</p>
        <h1>{isListening ? 'Recording.' : state === 'processing' ? 'One moment.' : isReady ? 'Got it.' : state === 'error' ? 'Try again.' : 'What’s on?'}</h1>
        <p className="instruction">
          {isListening ? 'Say the event, place, and time. Tap again when you’re done.' : state === 'processing' ? 'Transcribing your event with Gemini.' : isReady ? 'Here’s what I heard. Make it yours, then add it.' : state === 'error' ? voiceError : 'Tap to record an event into existence.'}
        </p>

        <button className="mic-button" type="button" onClick={listen} aria-label={isListening ? 'Listening for event details' : 'Start speaking'}>
          <span className="pulse pulse-a" /><span className="pulse pulse-b" />
          <span className="mic-core"><MicIcon /></span>
        </button>
        <p className="mic-caption">{isListening ? 'tap to stop' : state === 'processing' ? 'processing…' : 'tap to record'}</p>
      </section>

      <section className={`event-card ${isReady ? 'visible' : ''}`} aria-label="Event preview">
        <div className="card-topline">
          <span>event preview</span>
          {state === 'saved' && <span className="saved-note">opened in calendar ↗</span>}
        </div>
        <div className="event-main">
          <div className="event-time"><strong>{event?.start || '4:00 PM'}</strong><span>—</span><strong>{event?.end || '5:00 PM'}</strong></div>
          <div className="event-copy">
            <h2>{event?.title || fallbackEvent.title}</h2>
            <p>{event?.dateLabel || fallbackEvent.dateLabel}</p>
          </div>
        </div>
        {event?.location && <div className="location"><PinIcon /> {event.location}</div>}
        <div className="transcript">“{transcript}”</div>
        <button className="add-button" type="button" onClick={addToCalendar}><CalendarIcon /> Add to Google Calendar <span>↗</span></button>
      </section>

      <footer><span>Say it naturally.</span><span>We’ll handle the structure.</span></footer>
    </main>
  )
}
