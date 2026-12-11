# J.A.R.V.I.S. — Personal Command Centre

A browser-based personal command centre inspired by advanced aerospace instrumentation, scientific observatory interfaces, and the Stark-style HUD aesthetic. Built entirely with native web technologies—no AI APIs, no backend, and no runtime dependencies.

## Features & Subsystems

1. **01 COMMAND (`#/command`)** — Asymmetric tactical overview featuring a time-aware operational briefing, an interactive SVG harmonic phase aperture with diagnostic sweep, live chronometry, browser-exposed system/network telemetry, session activity stream, and subsystem directory.
2. **02 SYSTEMS (`#/systems`)** — Browser diagnostics displaying live `requestAnimationFrame` cadence and jitter with a DPR-scaled 2D Canvas sparkline, app uptime, `PerformanceObserver` long-task count, Chromium `performance.memory` (when supported), browser/OS/display metrics, `navigator.getBattery()` status (when supported), `navigator.connection` hints, and a **Refresh Probe** control.
3. **03 ORBIT (`#/orbit`)** — Lightweight 2D Canvas heliocentric solar system orrery with a deterministic star field, Sun and all eight planets, J2000.0 mean longitude approximations, pause/resume, time-warp speeds (`1d/s`–`1yr/s`), pan/zoom, planetary inspector, and side-by-side **Compare** mode.
4. **04 EARTH (`#/earth`)** — Equirectangular 2D SVG world map with real-time UTC solar terminator (day/night boundary), subsolar point (`SOL`), 10 clickable global reference stations, click-to-pin coordinates, station/coordinate search, opt-in browser GPS (`navigator.geolocation`), and local/solar time readouts.
5. **05 RADAR (`#/radar`)** — Interactive circular SVG radar simulation with adjustable sweep speed (`6`–`40 RPM`), range scales (`50`–`500 km`), click-to-place simulated contacts, signal intensity meter, and detection history. Explicitly marked as simulated instrumentation.
6. **06 TERMINAL (`#/terminal`)** — Local JavaScript command interpreter supporting `help`, `status`, `time`, `date`, `systems`, `orbit`, `earth`, `radar`, `notes`, `command`, `settings`, `theme`, `audio`, and `clear`, with persistent command history (`↑`/`↓`), `Tab` autocomplete, and suggestion chips.
7. **07 DATA CORE (`#/data-core`)** — Local personal information vault using **IndexedDB** (with `localStorage` fallback) for Notes (create, edit, delete with confirmation, search, category filter) and persistent Event Logs, plus Saved Settings summary, Session Info, and **Export JSON** backup.
8. **Cross-Cutting Systems**:
   - **Voice Command Interface (`V`)** — Browser-native Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) with a deterministic local matcher for 8 predefined commands (`Open systems`, `Open orbit`, `Open earth`, `Open radar`, `Open terminal`, `Show status`, `What time is it?`, `Go home`) and a manual text-command fallback.
   - **Audio Experience System (`M`)** — Synthesized Web Audio API cues (muted by default) with master volume, per-category toggles, and immediate mute/stop.
   - **Notification Centre (`N`) & Settings (`S`)** — Dismissible alert drawer, persistent preferences (`localStorage`), collapsible desktop navigation rail (`[`), and documented keyboard shortcuts (`?`).

---

## Technology Stack

- **Core**: Vanilla JavaScript (ES2022+ native ES Modules)
- **Markup & Styling**: Semantic HTML5, CSS3 Custom Properties, CSS Grid & Flexbox
- **Visualisation**: Inline `<svg>` + HTML5 2D `<canvas>` (DPR-scaled)
- **Audio & Speech**: Web Audio API, Web Speech API (`SpeechRecognition`)
- **Storage**: `IndexedDB` (`jarvis-data-core`) + `localStorage` (`jarvis.preferences.v1`, `jarvis.usage.v1`, `jarvis.terminal.history.v1`)
- **External Runtime Dependencies**: None (Google Fonts `Inter` and `IBM Plex Mono` are linked with system font fallbacks)

---

## Running Locally

Because native ES Modules (`<script type="module">`) require an HTTP(S) origin rather than `file://`, serve the repository with any static file server:

```bash
# Using Python 3
python -m http.server 8080

# Or using Node.js
npx serve .
```

Then open `http://localhost:8080` in your browser.

---

## Deploying to GitHub & Vercel

1. Push the repository to GitHub.
2. Import the repository in **Vercel**:
   - **Framework Preset**: `Other`
   - **Build Command**: *(leave empty — zero build step)*
   - **Output Directory**: `.`
3. [vercel.json](file:///c:/Users/adity/Downloads/JARVIS/vercel.json) is included with security headers and `geolocation`/`microphone` permissions scoped to `self`.

---

## Browser Compatibility

- **Recommended**: Recent desktop or mobile Chromium-based browsers (Microsoft Edge, Google Chrome) for full support of `navigator.userAgentData`, `navigator.getBattery()`, `navigator.connection`, `performance.memory`, and `webkitSpeechRecognition`.
- **Firefox / Safari**: Core interface, `COMMAND`, `ORBIT`, `EARTH`, `RADAR`, `TERMINAL`, `DATA CORE`, Web Audio, and Geolocation work cleanly; restricted Chromium-only hardware/network/speech APIs degrade gracefully with explicit `Restricted` / `N/A` indicators or manual fallbacks.

---

## Known Limitations

- **Browser Hardware Sandboxing**: Browsers do not expose CPU temperature, fan speed, per-process CPU load, or exact physical RAM usage. `02 SYSTEMS` displays only browser-exposed metrics and marks restricted sensors as `Restricted` / `N/A`.
- **Web Speech API Availability**: `SpeechRecognition` is not supported in all browsers (e.g., Firefox desktop) and requires HTTPS (or `localhost`) plus microphone permission; manual text commands remain available.
- **Geolocation Accuracy**: Desktop browsers without GPS hardware may fall back to approximate IP-derived coordinates when `GPS Fix` is requested.
- **Local-Only Persistence**: Notes, event logs, and preferences live in browser storage (`IndexedDB` / `localStorage`) and can be cleared by browser privacy sweeps; use **Export JSON** in `07 DATA CORE` to back up data.

---

## Privacy & Data Storage

- **No Backend / No Telemetry Upload**: All processing occurs locally in your browser.
- **No AI / No External Speech or Mapping APIs**: Terminal, Voice, Orbit, Earth, and Radar run deterministically in client-side JavaScript.
- **No Audio Recording**: Voice recognition relies solely on the browser's built-in `SpeechRecognition` interface; audio is never recorded or uploaded by this application.
