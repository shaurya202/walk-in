# walk-in

Phone-first web app that helps a new founder get their first in-person customers.

Paste your website and it reads what you sell, finds real nearby independent shops to stock or refer you (with the reason for each), maps a pedestrian walking route, generates printable one-page leave-behinds with unique tracked QR codes and ~15-second openers, logs visits by voice note, and shows which shops scanned, who to revisit, and what to change in your pitch.

## Does it work without an LLM?

Yes — completely zero-LLM and zero API keys required. Website reading uses HTML/JSON-LD parsing (`cheerio`), shop discovery uses OpenStreetMap (Nominatim + Overpass) and FOSSGIS pedestrian routing, voice notes use browser `MediaRecorder` + `SpeechRecognition`, and pitch/objection debriefs use deterministic rules.

## Quick start

```bash
npm install
npm start
```

Open `http://localhost:3000` (or the LAN URL printed at startup for phones on the same Wi-Fi).

To expose it publicly over HTTPS for cellular QR scans:

```bash
cloudflared tunnel --url http://localhost:3000
```

## Tests

```bash
npm test
```

## Landing page

The static landing page lives in `docs/` and is published via GitHub Pages.
