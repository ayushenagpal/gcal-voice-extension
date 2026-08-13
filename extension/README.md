# Tempo for Google Calendar

This is an unpacked Chrome extension. It places a compact **Speak an event** control in Google Calendar’s bottom-right corner. It records audio locally, then sends it to the Tempo voice server, which uses Gemini to transcribe and extract the event.

## One-time Gemini setup

1. Create a key in [Google AI Studio](https://aistudio.google.com/apikey).
2. In the project root, copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
3. In a terminal at the project root, run `npm run voice-server` and leave it running.

The key remains in `.env` on your computer. It is never packaged into, or accessible from, the Chrome extension.

## Install locally

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode**.
3. Choose **Load unpacked**.
4. Select this `extension` folder.
5. Open or refresh [Google Calendar](https://calendar.google.com).

Use the mic, review the editable event fields, then select **Add to calendar**. Tempo navigates within your already signed-in Google Calendar session to Google’s prefilled event-creation screen.

Chrome will request microphone permission for Google Calendar. The extension sends only the recorded voice clip to your local Tempo server at `127.0.0.1`, which submits it to Gemini for transcription and event extraction.
