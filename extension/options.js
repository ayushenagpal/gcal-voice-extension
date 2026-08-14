const form = document.querySelector('#settings-form')
const key = document.querySelector('#api-key')
const model = document.querySelector('#model')
const reveal = document.querySelector('#reveal')
const message = document.querySelector('#message')

const stored = await chrome.storage.local.get({ geminiApiKey: '', geminiModel: 'gemini-2.5-flash' })
key.value = stored.geminiApiKey
model.value = stored.geminiModel

reveal.addEventListener('click', () => {
  const visible = key.type === 'text'
  key.type = visible ? 'password' : 'text'
  reveal.textContent = visible ? 'Show' : 'Hide'
  reveal.setAttribute('aria-label', visible ? 'Show API key' : 'Hide API key')
})

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const apiKey = key.value.trim()
  if (!apiKey) { message.textContent = 'Paste a Gemini API key first.'; message.className = 'error'; return }
  await chrome.storage.local.set({ geminiApiKey: apiKey, geminiModel: model.value.trim() || 'gemini-2.5-flash' })
  message.textContent = 'Saved. Return to Google Calendar and tap Speak an event.'
  message.className = 'success'
})
