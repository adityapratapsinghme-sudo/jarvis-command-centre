J.A.R.V.I.S. — Personal Command Centre

A browser-based personal command centre inspired by advanced aerospace instrumentation, scientific observatory interfaces, and the Stark-style HUD aesthetic. Built entirely with native web technologies—no AI APIs, no backend, and no runtime dependencies.

Features & Subsystems
01 COMMAND (#/command) — Asymmetric tactical overview featuring a time-aware operational briefing, an interactive SVG harmonic phase aperture with diagnostic sweep, live chronometry, browser-exposed system/network telemetry, session activity stream, and subsystem directory.
02 SYSTEMS (#/systems) — Browser diagnostics displaying live requestAnimationFrame cadence and jitter with a DPR-scaled 2D Canvas sparkline, app uptime, PerformanceObserver long-task count, Chromium performance.memory (when supported), browser/OS/display metrics, navigator.getBattery() status (when supported), navigator.connection hints, and a Refresh Probe control.
03 ORBIT (#/orbit) — Lightweight 2D Canvas heliocentric solar system orrery with a deterministic star field, Sun and all eight planets, J2000.0 mean longitude approximations, pause/resume, time-warp speeds (1d/s–1yr/s), pan/zoom, planetary inspector, and side-by-side Compare mode.
04 EARTH (#/earth) — Equirectangular 2D SVG world map with real-time UTC solar terminator (day/night boundary), subsolar point (SOL), 10 clickable global reference stations, click-to-pin coordinates, station/coordinate search, opt-in browser GPS (navigator.geolocation), and local/solar time readouts.
05 RADAR (#/radar) — Interactive circular SVG radar simulation with adjustable sweep speed (6–40 RPM), range scales (50–500 km), click-to-place simulated contacts, signal intensity meter, and detection history. Explicitly marked as simulated instrumentation.
06 TERMINAL (#/terminal) — Local JavaScript command interpreter supporting help, status, time, date, systems, orbit, earth, radar, notes, command, settings, theme, audio, and clear, with persistent command history (↑/↓), Tab autocomplete, and suggestion chips.
07 DATA CORE (#/data-core) — Local personal information vault using IndexedDB (with localStorage fallback) for Notes (create, edit, delete with confirmation, search, category filter) and persistent Event Logs, plus Saved Settings summary, Session Info, and Export JSON backup.
Cross-Cutting Systems:
Voice Command Interface (V) — Browser-native Web Speech API (SpeechRecognition / webkitSpeechRecognition) with a deterministic local matcher for 8 predefined commands (Open systems, Open orbit, Open earth, Open radar, Open terminal, Show status, What time is it?, Go home) and a manual text-command fallback.
Audio Experience System (M) — Synthesized Web Audio API cues (muted by default) with master volume, per-category toggles, and immediate mute/stop.
Notification Centre (N) & Settings (S) — Dismissible alert drawer, persistent preferences (localStorage), collapsible desktop navigation rail ([), and documented keyboard shortcuts (?).
Technology Stack
Core: Vanilla JavaScript (ES2022+ native ES Modules)
Markup & Styling: Semantic HTML5, CSS3 Custom Properties, CSS Grid & Flexbox
Visualisation: Inline <svg> + HTML5 2D <canvas> (DPR-scaled)
Audio & Speech: Web Audio API, Web Speech API (SpeechRecognition)
Storage: IndexedDB (jarvis-data-core) + localStorage (jarvis.preferences.v1, jarvis.usage.v1, jarvis.terminal.history.v1)
External Runtime Dependencies: None (Google Fonts Inter and IBM Plex Mono are linked with system font fallbacks)
