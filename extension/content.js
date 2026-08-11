(() => {
  if (document.getElementById('tempo-voice-calendar')) return

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
  const root = document.createElement('div')
  root.id = 'tempo-voice-calendar'
  root.innerHTML = `
    <button class="tempo-launcher" type="button" aria-label="Create an event by voice" aria-expanded="false">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v4M8.5 21h7"/></svg>
      <span>Speak an event</span>
    </button>
    <section class="tempo-panel" aria-label="Tempo voice event assistant" aria-hidden="true">
      <header>
        <div class="tempo-brand"><b>t</b><span>tempo</span></div>
        <button class="tempo-close" type="button" aria-label="Close Tempo">×</button>
      </header>
      <div class="tempo-listen-area">
        <button class="tempo-mic" type="button" aria-label="Start listening">
          <span class="tempo-ring"></span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v4M8.5 21h7"/></svg>
        </button>
        <p class="tempo-status">Tap and say it naturally.</p>
        <p class="tempo-hint">“Dance, 4 to 5 p.m. at Rae Dance Studio”</p>
      </div>
      <form class="tempo-event-form" novalidate>
        <label><span>Event</span><input name="title" autocomplete="off" placeholder="Dance" required></label>
        <label><span>Location</span><input name="location" autocomplete="off" placeholder="Rae Dance Studio"></label>
        <div class="tempo-date-row">
          <label><span>Date</span><input name="date" type="date" required></label>
          <label><span>From</span><input name="start" type="time" required></label>
          <label><span>To</span><input name="end" type="time" required></label>
        </div>
        <p class="tempo-transcript" aria-live="polite"></p>
        <button class="tempo-add" type="submit"><span>+</span> Add to calendar</button>
      </form>
    </section>
  `
  document.body.appendChild(root)

  const launcher = root.querySelector('.tempo-launcher')
  const panel = root.querySelector('.tempo-panel')
  const close = root.querySelector('.tempo-close')
  const mic = root.querySelector('.tempo-mic')
  const status = root.querySelector('.tempo-status')
  const hint = root.querySelector('.tempo-hint')
  const transcript = root.querySelector('.tempo-transcript')
  const form = root.querySelector('.tempo-event-form')
  const fields = Object.fromEntries([...form.elements].filter((element) => element.name).map((element) => [element.name, element]))
  let recognition

  fields.date.value = toInputDate(new Date())

  function setPanel(open) {
    panel.setAttribute('aria-hidden', String(!open))
    launcher.setAttribute('aria-expanded', String(open))
    root.classList.toggle('tempo-open', open)
    if (open) fields.title.focus()
  }

  function cleanTime(time) {
    return time.replace(/\./g, '').replace(/\s+/g, ' ').trim().toLowerCase()
  }

  function parseTime(time) {
    const match = cleanTime(time).match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/)
    if (!match) return null
    let hours = Number(match[1])
    const minutes = Number(match[2] || 0)
    const meridiem = match[3]
    if (meridiem === 'pm' && hours !== 12) hours += 12
    if (meridiem === 'am' && hours === 12) hours = 0
    return { hours, minutes, meridiem }
  }

  function timeValue(parts) {
    return `${String(parts.hours).padStart(2, '0')}:${String(parts.minutes).padStart(2, '0')}`
  }

  function toInputDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }

  function titleCase(value) {
    return value ? value.charAt(0).toUpperCase() + value.slice(1) : 'New event'
  }

  function parseEvent(words) {
    const cleaned = words.replace(/[.?!]/g, '').replace(/\s+/g, ' ').trim()
    const date = new Date()
    if (/\btomorrow\b/i.test(cleaned)) date.setDate(date.getDate() + 1)

    const range = cleaned.match(/(?:\b(?:at|from)\s*)?(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?)\s*(?:to|until|through|[-–])\s*(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?)/i)
    let startText = range?.[1] || ''
    const endText = range?.[2] || ''
    const endMeridiem = endText.match(/(a\.?m\.?|p\.?m\.?)/i)?.[1]
    if (startText && endMeridiem && !/(a\.?m\.?|p\.?m\.?)/i.test(startText)) startText += ` ${endMeridiem}`

    const details = cleaned
      .replace(/^(?:create|add|schedule|put)\s+(?:something like\s+)?(?:a|an)?\s*/i, '')
      .replace(range?.[0] || '', '')
      .replace(/\b(?:today|tomorrow)\b/ig, '')
      .replace(/\s+/g, ' ')
      .trim()
    const locationMatch = details.match(/\bat\s+(.+)$/i)
    const title = details
      .replace(/\s+at\s+.*$/i, '')
      .replace(/\b(event|appointment|meeting)\b/ig, '')
      .replace(/\s+/g, ' ')
      .trim()

    return {
      title: titleCase(title),
      location: locationMatch?.[1]?.trim() || '',
      date: toInputDate(date),
      start: timeValue(parseTime(startText) || { hours: 9, minutes: 0 }),
      end: timeValue(parseTime(endText) || { hours: 10, minutes: 0 }),
    }
  }

  function fillEvent(event) {
    Object.entries(event).forEach(([key, value]) => { fields[key].value = value })
  }

  function setListening(listening) {
    root.classList.toggle('tempo-listening', listening)
    mic.setAttribute('aria-label', listening ? 'Listening for your event' : 'Start listening')
  }

  function startListening() {
    if (!SpeechRecognition) {
      status.textContent = 'Voice input needs Chrome. You can still edit the event below.'
      hint.textContent = 'Type the details, then add it to your calendar.'
      return
    }
    let heardFinalResult = false
    recognition?.abort()
    recognition = new SpeechRecognition()
    recognition.lang = 'en-US'
    recognition.interimResults = true
    recognition.continuous = false
    recognition.onstart = () => {
      setListening(true)
      status.textContent = 'Listening…'
      hint.textContent = 'Include the event, time, and place.'
      transcript.textContent = ''
    }
    recognition.onresult = (result) => {
      const words = Array.from(result.results).map((entry) => entry[0].transcript).join('').trim()
      transcript.textContent = words ? `“${words}”` : ''
      if (result.results[result.results.length - 1].isFinal) {
        heardFinalResult = true
        fillEvent(parseEvent(words))
        status.textContent = 'Check it, then add it.'
        hint.textContent = 'You can edit any field before it lands on your calendar.'
        setListening(false)
      }
    }
    recognition.onerror = (event) => {
      setListening(false)
      const messages = {
        'not-allowed': 'Microphone access is blocked by Chrome.',
        'service-not-allowed': 'Chrome’s speech service is blocked.',
        network: 'Chrome could not reach its speech service.',
        'no-speech': 'I didn’t hear anything that time.',
      }
      status.textContent = messages[event.error] || 'Voice recognition stopped unexpectedly.'
      hint.textContent = 'Allow mic access, then try again—or edit the fields below.'
    }
    recognition.onend = () => {
      setListening(false)
      if (!heardFinalResult && !transcript.textContent) {
        status.textContent = 'I didn’t catch that.'
        hint.textContent = 'Try: “Dance, 4 to 5 p.m. at Rae Dance Studio.”'
      }
    }
    setListening(true)
    status.textContent = 'Getting the microphone ready…'
    hint.textContent = 'Allow Chrome to use your microphone if prompted.'
    transcript.textContent = ''
    try {
      recognition.start()
    } catch {
      setListening(false)
      status.textContent = 'The microphone is already in use.'
      hint.textContent = 'Wait a moment, then try again.'
    }
  }

  function googleDate(date, time) {
    const [year, month, day] = date.split('-')
    const [hours, minutes] = time.split(':')
    return `${year}${month}${day}T${hours}${minutes}00`
  }

  launcher.addEventListener('click', () => setPanel(true))
  close.addEventListener('click', () => setPanel(false))
  mic.addEventListener('click', startListening)
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (!form.reportValidity()) return
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: fields.title.value.trim(),
      location: fields.location.value.trim(),
      dates: `${googleDate(fields.date.value, fields.start.value)}/${googleDate(fields.date.value, fields.end.value)}`,
    })
    window.location.assign(`https://calendar.google.com/calendar/render?${params.toString()}`)
  })
})()
