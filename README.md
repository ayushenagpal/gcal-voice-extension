# Tempo

**Calendar, without the taps.** Tempo is a voice-to-event layer for Google Calendar.

The shareable product is the Chrome extension in [`extension/`](./extension). It records a short voice command, asks Gemini to transcribe and structure the event, then lets you verify the details before handing off to Google Calendar’s own event composer.

## Quick start

Follow the complete [extension setup guide](./extension/README.md). In short: load `extension/` from `chrome://extensions`, add your own Gemini key in Tempo’s extension options, and refresh Google Calendar.

## Product principles

- **Review before writing:** Tempo never silently creates an event.
- **Calendar stays canonical:** the final save happens in Google Calendar.
- **Bring your own key:** each person controls their own Gemini API key and usage.
- **No Tempo server:** recordings go directly from the extension to Google’s Gemini API.

## Quality checks

```bash
npm install
npm test
npm run build
node --check extension/content.js
node --check extension/background.js
```

## Project structure

| Path | Purpose |
| --- | --- |
| `extension/` | Standalone Chrome extension and its setup UI |
| `extension/background.js` | Secure extension-side Gemini request broker |
| `extension/normalizer.js` | Deterministic time/date repair after transcription |
| `src/` | Standalone web prototype |
| `server.mjs` | Optional local server for the web prototype |

See the [extension README](./extension/README.md) for privacy, troubleshooting, and Mac app-shortcut guidance.
