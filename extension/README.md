# Tempo for Google Calendar

This is an unpacked Chrome extension. It places a compact **Speak an event** control in Google Calendar’s bottom-right corner.

## Install locally

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode**.
3. Choose **Load unpacked**.
4. Select this `extension` folder.
5. Open or refresh [Google Calendar](https://calendar.google.com).

Use the mic, review the editable event fields, then select **Add to calendar**. Tempo navigates within your already signed-in Google Calendar session to Google’s prefilled event-creation screen.

Voice recognition uses Chrome’s built-in Web Speech API; microphone permission is requested by Chrome when needed. The extension does not send the spoken text to a separate Tempo server.
