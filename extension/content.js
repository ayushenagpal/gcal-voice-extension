(() => {
  if (document.getElementById('tempo-voice-calendar')) return

  const root = document.createElement('div')
  root.id = 'tempo-voice-calendar'
  root.innerHTML = `
    <button class="tempo-launcher" type="button" aria-label="Create an event by voice" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v4M8.5 21h7"/></svg><span>Speak an event</span></button>
    <section class="tempo-panel" aria-label="Tempo voice event assistant" aria-hidden="true">
      <header><div class="tempo-brand"><b>t</b><span>tempo</span></div><button class="tempo-close" type="button" aria-label="Close Tempo">×</button></header>
      <div class="tempo-listen-area"><button class="tempo-mic" type="button" aria-label="Start recording"><span class="tempo-ring"></span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v4M8.5 21h7"/></svg></button><p class="tempo-status" aria-live="polite">Checking Tempo…</p><p class="tempo-hint">“Dance, 4 to 5 p.m. at Rae Dance Studio”</p><button class="tempo-setup" type="button" hidden>Set up Tempo <span>→</span></button></div>
      <form class="tempo-event-form" novalidate><label><span>Event</span><input name="title" autocomplete="off" placeholder="Dance" required></label><label><span>Location</span><input name="location" autocomplete="off" placeholder="Rae Dance Studio"></label><div class="tempo-date-row"><label><span>Date</span><input name="date" type="date" required></label><label><span>From</span><input name="start" type="time" required></label><label><span>To</span><input name="end" type="time" required></label></div><p class="tempo-transcript" aria-live="polite"></p><div class="tempo-actions"><button class="tempo-reset" type="button">Clear</button><button class="tempo-add" type="submit"><span>+</span> Add to calendar</button></div></form>
    </section>`
  document.body.appendChild(root)

  const launcher = root.querySelector('.tempo-launcher')
  const panel = root.querySelector('.tempo-panel')
  const close = root.querySelector('.tempo-close')
  const mic = root.querySelector('.tempo-mic')
  const status = root.querySelector('.tempo-status')
  const hint = root.querySelector('.tempo-hint')
  const setup = root.querySelector('.tempo-setup')
  const transcript = root.querySelector('.tempo-transcript')
  const form = root.querySelector('.tempo-event-form')
  const fields = Object.fromEntries([...form.elements].filter((element) => element.name).map((element) => [element.name, element]))
  const reset = root.querySelector('.tempo-reset')
  let recorder
  let audioStream
  let audioChunks = []
  let recordingTimer
  let secondsRecorded = 0
  let configured = false
  let discardRecording = false

  fields.date.value = toInputDate(new Date())

  function toInputDate(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
  function setPanel(open) { panel.setAttribute('aria-hidden', String(!open)); launcher.setAttribute('aria-expanded', String(open)); root.classList.toggle('tempo-open', open); if (open) { checkSetup(); fields.title.focus() } }
  function setRecording(recording) {
    root.classList.toggle('tempo-listening', recording)
    mic.setAttribute('aria-label', recording ? 'Stop recording' : 'Start recording')
    clearInterval(recordingTimer)
    if (recording) {
      secondsRecorded = 0
      recordingTimer = setInterval(() => { secondsRecorded += 1; status.textContent = `Recording ${String(Math.floor(secondsRecorded / 60)).padStart(2, '0')}:${String(secondsRecorded % 60).padStart(2, '0')} — tap to finish`; if (secondsRecorded >= 75) { status.textContent = 'Recording limit reached — building your event…'; recorder?.stop() } }, 1000)
    }
  }
  function setSetupRequired(message) { configured = false; setup.hidden = false; mic.disabled = false; status.textContent = message; hint.textContent = 'Add a Gemini key once, then Tempo is ready whenever Calendar is open.' }
  async function checkSetup() {
    status.textContent = 'Checking Tempo…'
    try {
      const response = await chrome.runtime.sendMessage({ type: 'tempo-status' })
      if (!response?.configured) return setSetupRequired('Add your Gemini key to get started.')
      configured = true
      setup.hidden = true
      status.textContent = 'Ready when you are.'
      hint.textContent = 'Tap to record. Tap again when you’re done.'
    } catch { setSetupRequired('Tempo needs a quick setup.') }
  }
  function fillEvent(event) {
    fields.title.value = event.title || ''
    fields.location.value = event.location || ''
    fields.date.value = event.date || toInputDate(new Date())
    fields.start.value = event.startTime || ''
    fields.end.value = event.endTime || ''
    transcript.textContent = event.transcript ? `“${event.transcript}”` : ''
    status.textContent = event.confidenceNote || 'Check it, then add it.'
    hint.textContent = event.confidenceNote ? 'Edit any field that needs a quick correction.' : 'Everything stays editable before it lands on your calendar.'
  }
  function stopTracks() { audioStream?.getTracks().forEach((track) => track.stop()); audioStream = null }
  function resetForm() { form.reset(); fields.date.value = toInputDate(new Date()); transcript.textContent = ''; status.textContent = configured ? 'Ready when you are.' : 'Add your Gemini key to get started.'; hint.textContent = configured ? 'Tap to record. Tap again when you’re done.' : 'Add a Gemini key once, then Tempo is ready whenever Calendar is open.' }
  function blobToBase64(blob) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = reject; reader.readAsDataURL(blob) }) }
  async function processAudio() {
    const blob = new Blob(audioChunks, { type: recorder.mimeType || 'audio/webm' })
    if (blob.size < 1200) throw new Error('That recording was too short. Hold the microphone a little longer and try again.')
    status.textContent = 'Building your event…'
    hint.textContent = 'Transcribing and checking the details.'
    const response = await chrome.runtime.sendMessage({ type: 'tempo-transcribe', audioBase64: await blobToBase64(blob), mimeType: blob.type, today: toInputDate(new Date()), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })
    if (!response?.ok) {
      if (response?.code === 'not-configured' || response?.code === 'key-rejected') setSetupRequired(response.error)
      throw new Error(response?.error || 'Voice processing failed.')
    }
    fillEvent(response.event)
  }
  async function toggleRecording() {
    if (recorder?.state === 'recording') { recorder.stop(); setRecording(false); status.textContent = 'Building your event…'; return }
    if (!configured) { setSetupRequired('Add your Gemini key to record an event.'); return }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { status.textContent = 'This browser cannot record audio.'; hint.textContent = 'Use current Chrome, then reload Google Calendar.'; return }
    try {
      audioStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      const preferredType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : ''
      recorder = new MediaRecorder(audioStream, preferredType ? { mimeType: preferredType } : undefined)
      audioChunks = []
      recorder.ondataavailable = (event) => { if (event.data.size) audioChunks.push(event.data) }
      recorder.onerror = () => { stopTracks(); setRecording(false); status.textContent = 'The recorder stopped unexpectedly.'; hint.textContent = 'Try recording once more.' }
      recorder.onstop = async () => { stopTracks(); if (discardRecording) { discardRecording = false; return } try { await processAudio() } catch (error) { status.textContent = error.message; if (configured) hint.textContent = 'Try again or edit the fields below.' } }
      recorder.start()
      setRecording(true)
      transcript.textContent = ''
      status.textContent = 'Recording 00:00 — tap to finish'
      hint.textContent = 'Say the event, time, and location naturally.'
    } catch (error) {
      status.textContent = error.name === 'NotAllowedError' ? 'Microphone access is blocked by Chrome.' : 'I could not start the microphone.'
      hint.textContent = 'Allow microphone access for Google Calendar, then try again.'
      stopTracks()
    }
  }
  function googleDate(date, time) { const [year, month, day] = date.split('-'); const [hours, minutes] = time.split(':'); return `${year}${month}${day}T${hours}${minutes}00` }
  launcher.addEventListener('click', () => setPanel(true))
  close.addEventListener('click', () => { discardRecording = true; if (recorder?.state === 'recording') recorder.stop(); setRecording(false); stopTracks(); setPanel(false) })
  setup.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'tempo-open-options' }))
  mic.addEventListener('click', toggleRecording)
  reset.addEventListener('click', resetForm)
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && panel.getAttribute('aria-hidden') === 'false') close.click() })
  form.addEventListener('submit', (event) => { event.preventDefault(); if (!form.reportValidity()) return; const params = new URLSearchParams({ action: 'TEMPLATE', text: fields.title.value.trim(), location: fields.location.value.trim(), dates: `${googleDate(fields.date.value, fields.start.value)}/${googleDate(fields.date.value, fields.end.value)}` }); window.location.assign(`https://calendar.google.com/calendar/render?${params.toString()}`) })
})()
