import { useEffect, useRef, useState } from 'react'

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition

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
  const recognitionRef = useRef(null)

  useEffect(() => () => recognitionRef.current?.abort(), [])

  function listen() {
    if (!SpeechRecognition) {
      setVoiceError('Voice recognition is not available here. Open Tempo in Chrome to use the mic.')
      setState('error')
      return
    }
    let heardFinalResult = false
    const recognition = new SpeechRecognition()
    recognition.lang = 'en-US'
    recognition.interimResults = true
    recognition.continuous = false
    setVoiceError('')
    setTranscript('')
    setEvent(null)
    setState('listening')
    recognition.onstart = () => { setState('listening') }
    recognition.onresult = (result) => {
      const words = Array.from(result.results).map((item) => item[0].transcript).join('')
      setTranscript(words)
      if (result.results[result.results.length - 1].isFinal) {
        heardFinalResult = true
        setEvent(parseEvent(words))
        setState('ready')
      }
    }
    recognition.onerror = (error) => {
      const messages = {
        'not-allowed': 'Microphone access is blocked. Allow it in Chrome, then try again.',
        'service-not-allowed': 'Chrome’s speech service is blocked. Check your browser privacy settings.',
        network: 'The speech service could not connect. Check your internet and try again.',
        'no-speech': 'I didn’t hear anything. Keep the mic close and try once more.',
      }
      setVoiceError(messages[error.error] || 'Voice recognition stopped unexpectedly. Please try again.')
      setState('error')
    }
    recognition.onend = () => {
      if (!heardFinalResult) {
        setState((current) => {
          if (current !== 'listening') return current
          setVoiceError('I didn’t catch that. Try speaking the event, time, then location.')
          return 'error'
        })
      }
    }
    recognitionRef.current = recognition
    try {
      recognition.start()
    } catch {
      setVoiceError('The microphone is already in use. Wait a moment, then try again.')
      setState('error')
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
        <h1>{isListening ? 'I’m listening.' : isReady ? 'Got it.' : state === 'error' ? 'Try again.' : 'What’s on?'}</h1>
        <p className="instruction">
          {isListening ? 'Say the event, place, and time.' : isReady ? 'Here’s what I heard. Make it yours, then add it.' : state === 'error' ? voiceError : 'Tap to speak an event into existence.'}
        </p>

        <button className="mic-button" type="button" onClick={listen} aria-label={isListening ? 'Listening for event details' : 'Start speaking'}>
          <span className="pulse pulse-a" /><span className="pulse pulse-b" />
          <span className="mic-core"><MicIcon /></span>
        </button>
        <p className="mic-caption">{isListening ? 'listening…' : 'tap to speak'}</p>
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
