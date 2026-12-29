# walk-in

Phone-first web app that helps a new founder get their first in-person customers.

- **Landing page**: https://shaurya202.github.io/walk-in/
- **Zero-backend browser app**: https://shaurya202.github.io/walk-in/app/

## Zero-backend & zero-LLM

The GitHub Pages app runs completely in the browser with no backend, no database, and no LLM API keys:

- Website reading: CORS-open `r.jina.ai` reader + deterministic parsing (editable inline)
- Nearby shops: OpenStreetMap Overpass (`GET`, mirror fallback) + Nominatim geocoding
- Walking routes: Nearest-neighbor + 2-opt ordering + FOSSGIS pedestrian foot router on Leaflet
- QR leave-behinds: Offline SVG QR generation (`qrcode-generator`) opening self-contained `#sheet=...` pages with UTM links for your site analytics
- Voice notes & debrief: `MediaRecorder` audio stored in IndexedDB + `SpeechRecognition` live transcript + rule-based revisit ranking and pitch suggestions

## Optional local Node server

If you want server-side website fetching and cross-device QR scan logging (`/s/:token`):

```bash
npm install
npm start
```

Tests:

```bash
npm test
```
