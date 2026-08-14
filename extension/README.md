# Tempo for Google Calendar

Tempo is a small Chrome extension for speaking Calendar events into existence. It lives inside Google Calendar, records a short voice note, and returns an editable event preview before opening Google’s own event composer.

It is intentionally not a replacement calendar. Tempo handles the sentence; Google Calendar remains the source of truth.

## What you need

- Google Chrome on desktop (or another Chromium browser that supports Chrome extensions)
- A Google account signed into [Google Calendar](https://calendar.google.com)
- Your own Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

Tempo uses the `gemini-2.5-flash` model by default. Google’s free tier and limits can change, so review the current Gemini API terms in AI Studio before sharing keys or relying on a quota.

## Install Tempo

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode**.
4. Select **Load unpacked**.
5. Choose this `extension` folder.
6. On the Tempo card, select **Details** → **Extension options**.
7. Paste your Gemini API key and select **Save key securely**.
8. Open or refresh Google Calendar.

The bottom-right **Speak an event** control is now ready.

## Use it

1. Select **Speak an event**.
2. Tap the microphone and say the event naturally.
3. Tap the microphone again to finish. Tempo records for up to 75 seconds.
4. Review the title, place, date, and time. Every field is editable.
5. Select **Add to calendar**. Google Calendar opens its own prefilled event composer, where you make the final save.

Try: _“Dance, 4 to 5 p.m. at Rae Dance Studio this Saturday.”_

Tempo repairs common voice artifacts such as `4 5 PM` and `45 PM` into a 4:00–5:00 PM time range. If any detail is uncertain, it tells you to confirm it before adding the event.

## Privacy and keys

- Your key is stored in `chrome.storage.local`, inside your Chrome profile.
- The extension sends the recorded clip to Google’s Gemini API only to transcribe and structure your requested event.
- Tempo has no backend, account system, analytics, or recording storage.
- Do not share your API key. Restrict it in Google Cloud/AI Studio to the Generative Language API and rotate it if you believe it was exposed.

## Google Calendar as a Mac app

If your Calendar shortcut was installed from **Chrome**—Chrome’s “Install page as app” or “Create shortcut / Open as window” flow—Tempo works there too. It is still a Chrome window using the same profile, and Tempo’s content script runs on `calendar.google.com`. Fully quit/reopen the Calendar app after loading or updating Tempo.

If the shortcut is a **Safari Web App**, Tempo cannot run inside it; Safari does not use Chrome extensions. Use the Chrome-installed Calendar app, or open Calendar in Chrome, instead.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| “Add your Gemini key” | Open Tempo’s extension options, save your key, then reopen the Tempo panel. |
| “Microphone access is blocked” | In Chrome’s site settings for `calendar.google.com`, allow Microphone and retry. |
| “Key rejected” | Confirm the key in AI Studio, check its API restrictions, save again, and retry. |
| Empty or incorrect times | Speak the start and end clearly, then correct the editable fields before adding. |
| Tempo does not appear | In `chrome://extensions`, confirm Tempo is enabled, then refresh Calendar. |

## For development

Run the checks before sharing a change:

```bash
npm test
npm run build
node --check extension/content.js
node --check extension/background.js
```

The root `server.mjs` remains available for local web-app experimentation. It is not required for the Chrome extension.
