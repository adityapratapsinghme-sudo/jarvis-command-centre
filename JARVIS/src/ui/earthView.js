import { audio } from '../core/audio.js';
import {
  EARTH_STATIONS,
  MAP_H,
  MAP_W,
  WORLD_LAND_PATHS,
  computeSolarElevation,
  computeSolarPosition,
  computeTerminatorPaths,
  projectLonLat,
  unprojectXY
} from '../core/earthData.js';
import { notifications } from '../core/notifications.js';
import { createProvenanceTag } from '../core/provenance.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function formatLatLon(lat, lon) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}° ${ns}, ${Math.abs(lon).toFixed(2)}° ${ew}`;
}

function formatZoneTime(date, tz) {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(date);
  } catch {
    return 'Unavailable';
  }
}

function formatZoneOffset(date, tz) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'shortOffset'
    }).formatToParts(date);
    return parts.find((p) => p.type === 'timeZoneName')?.value || tz;
  } catch {
    return 'Local';
  }
}

function formatSolarApproxTime(date, lonDeg) {
  const offsetHours = lonDeg / 15;
  const approxMs = date.getTime() + offsetHours * 3_600_000;
  const d = new Date(approxMs);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  const sign = offsetHours >= 0 ? '+' : '−';
  return {
    time: `${hh}:${mm}:${ss}`,
    offset: `Solar UTC${sign}${Math.abs(offsetHours).toFixed(1)}h`
  };
}

/**
 * Render the 04 EARTH scientific observation module.
 * @param {HTMLElement} container
 * @param {{
 *   activity: import('../core/telemetry.js').ActivityTracker,
 *   onReturn: () => void,
 *   onBack: () => void
 * }} ctx
 * @returns {() => void}
 */
export function renderEarthView(container, ctx) {
  const root = document.createElement('section');
  root.className = 'earth-canvas-layout';
  root.setAttribute('aria-label', 'Earth Observation Interface');

  /** @type {{ kind: 'station' | 'custom' | 'gps', name: string, region: string, lat: number, lon: number, tz: string | null, notes: string, stationId?: string }} */
  let target = {
    kind: 'station',
    stationId: 'bengaluru',
    name: 'Bengaluru',
    region: 'India · South Asia',
    lat: 12.972,
    lon: 77.595,
    tz: 'Asia/Kolkata',
    notes: 'Deccan plateau aerospace & telemetry station.'
  };

  // =========================================================================
  // Left / Main Map Area
  // =========================================================================
  const colMap = document.createElement('div');
  colMap.className = 'editorial-col earth-map-col';

  const headerBar = document.createElement('div');
  headerBar.className = 'orbit-header-bar';
  headerBar.innerHTML = `
    <div class="orbit-title-wrap">
      <div class="briefing-eyebrow">
        <span class="eyebrow-tick"></span>
        <span class="mono-label">Subsystem 04 // Planetary Observation</span>
      </div>
      <h1 class="staged-title">Earth Observation</h1>
    </div>
  `;

  const utcMeta = document.createElement('div');
  utcMeta.className = 'orbit-epoch-meta';
  utcMeta.innerHTML = `
    <span class="mono-label">Solar Model</span>
    <span class="mono-value orbit-epoch-val" data-field="earth-utc">--:--:-- UTC</span>
  `;
  utcMeta.appendChild(createProvenanceTag('CALC', 'Real-time UTC solar terminator approximation'));
  headerBar.appendChild(utcMeta);

  // Coordinate Search & GPS Toolbar
  const searchForm = document.createElement('form');
  searchForm.className = 'earth-search-bar';
  searchForm.innerHTML = `
    <input
      type="text"
      class="earth-search-input"
      placeholder="Search station (e.g. Tokyo) or coordinates (lat, lon)…"
      aria-label="Search geographical location or coordinates"
    />
    <button type="submit" class="sweep-trigger">Locate</button>
    <button type="button" class="drawer-action-btn" data-action="gps">GPS Fix</button>
  `;
  const searchInput = searchForm.querySelector('.earth-search-input');
  const gpsBtn = searchForm.querySelector('[data-action="gps"]');

  const searchFeedback = document.createElement('div');
  searchFeedback.className = 'earth-search-feedback mono-label';
  searchFeedback.hidden = true;

  // Interactive SVG World Map
  const mapFrame = document.createElement('div');
  mapFrame.className = 'earth-map-frame';

  const svg = svgEl('svg', {
    class: 'earth-svg',
    viewBox: `0 0 ${MAP_W} ${MAP_H}`,
    role: 'img',
    'aria-label': 'Interactive 2D world map with live day/night solar terminator'
  });

  // 1. Graticule (30 deg grid + equator + tropics)
  const gridGroup = svgEl('g', { stroke: 'rgba(168, 198, 228, 0.07)', 'stroke-width': 0.7 });
  for (let lon = -150; lon <= 150; lon += 30) {
    const [x] = projectLonLat(lon, 0);
    gridGroup.appendChild(svgEl('line', { x1: x, y1: 0, x2: x, y2: MAP_H }));
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const [, y] = projectLonLat(0, lat);
    gridGroup.appendChild(
      svgEl('line', {
        x1: 0,
        y1: y,
        x2: MAP_W,
        y2: y,
        stroke: lat === 0 ? 'rgba(102, 199, 226, 0.16)' : 'rgba(168, 198, 228, 0.07)'
      })
    );
  }
  for (const tropic of [23.44, -23.44]) {
    const [, y] = projectLonLat(0, tropic);
    gridGroup.appendChild(
      svgEl('line', {
        x1: 0,
        y1: y.toFixed(1),
        x2: MAP_W,
        y2: y.toFixed(1),
        stroke: 'rgba(168, 198, 228, 0.05)',
        'stroke-dasharray': '2 4'
      })
    );
  }
  svg.appendChild(gridGroup);

  // 2. Continents
  const landGroup = svgEl('g', {
    fill: 'rgba(20, 32, 46, 0.72)',
    stroke: 'rgba(102, 199, 226, 0.28)',
    'stroke-width': 0.85,
    'stroke-linejoin': 'round'
  });
  for (const d of WORLD_LAND_PATHS) {
    landGroup.appendChild(svgEl('path', { d }));
  }
  svg.appendChild(landGroup);

  // 3. Night-side Shadow & Terminator Curve
  const nightShade = svgEl('path', {
    fill: 'rgba(2, 4, 8, 0.58)',
    stroke: 'none',
    'pointer-events': 'none'
  });
  const terminatorLine = svgEl('path', {
    fill: 'none',
    stroke: 'rgba(204, 160, 89, 0.55)',
    'stroke-width': 1,
    'stroke-dasharray': '3 3',
    'pointer-events': 'none'
  });
  svg.append(nightShade, terminatorLine);

  // 4. Subsolar Point Marker
  const sunMarker = svgEl('g', { 'pointer-events': 'none' });
  const sunCircle = svgEl('circle', {
    r: 4.5,
    fill: 'rgba(230, 184, 106, 0.22)',
    stroke: '#e6b86a',
    'stroke-width': 1
  });
  const sunDot = svgEl('circle', { r: 1.5, fill: '#e6b86a' });
  const sunText = svgEl('text', {
    x: 7,
    y: 3,
    fill: 'rgba(230, 184, 106, 0.8)',
    'font-family': 'IBM Plex Mono, monospace',
    'font-size': '7.5'
  });
  sunText.textContent = 'SOL';
  sunMarker.append(sunCircle, sunDot, sunText);
  svg.appendChild(sunMarker);

  // 5. Clickable Station Markers
  const stationsGroup = svgEl('g');
  /** @type {Map<string, SVGGElement>} */
  const stationMarkers = new Map();

  for (const st of EARTH_STATIONS) {
    const [sx, sy] = projectLonLat(st.lon, st.lat);
    const g = svgEl('g', {
      class: 'earth-station-marker',
      transform: `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`,
      tabindex: '0',
      role: 'button',
      'aria-label': `${st.name} (${st.code})`
    });

    const hit = svgEl('circle', { r: 9, fill: 'transparent' });
    const ring = svgEl('circle', {
      class: 'station-ring',
      r: 5.5,
      fill: 'none',
      stroke: 'transparent',
      'stroke-width': 1
    });
    const dot = svgEl('circle', {
      class: 'station-dot',
      r: 2.3,
      fill: '#a5b4c6'
    });
    const label = svgEl('text', {
      x: 5,
      y: -4,
      fill: 'rgba(165, 180, 198, 0.72)',
      'font-family': 'IBM Plex Mono, monospace',
      'font-size': '7.5',
      'letter-spacing': '0.06em'
    });
    label.textContent = st.code;

    g.append(hit, ring, dot, label);
    g.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.playButtonClick();
      selectStation(st);
    });
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectStation(st);
      }
    });

    stationMarkers.set(st.id, g);
    stationsGroup.appendChild(g);
  }
  svg.appendChild(stationsGroup);

  // 6. Custom / GPS Target Reticle
  const customPin = svgEl('g', { 'pointer-events': 'none', visibility: 'hidden' });
  customPin.appendChild(
    svgEl('circle', { r: 6, fill: 'none', stroke: '#66c7e2', 'stroke-width': 1.2 })
  );
  customPin.appendChild(svgEl('circle', { r: 2, fill: '#66c7e2' }));
  svg.appendChild(customPin);

  mapFrame.appendChild(svg);

  // Live Cursor Coordinate Bar
  const cursorBar = document.createElement('div');
  cursorBar.className = 'earth-cursor-bar';
  cursorBar.innerHTML = `
    <span class="mono-label">Cursor <span class="mono-value earth-cursor-val" data-field="cursor-coords">Hover map to sample</span></span>
    <span class="mono-label">Click map to pin coordinate</span>
  `;

  // Quick Station Chips
  const stationStrip = document.createElement('div');
  stationStrip.className = 'orbit-body-strip';
  stationStrip.setAttribute('aria-label', 'Reference observation stations');
  /** @type {Map<string, HTMLButtonElement>} */
  const stationButtons = new Map();
  for (const st of EARTH_STATIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'orbit-body-chip';
    btn.textContent = st.code;
    btn.title = `${st.name} — ${st.region}`;
    btn.addEventListener('click', () => {
      audio.playButtonClick();
      selectStation(st);
    });
    stationButtons.set(st.id, btn);
    stationStrip.appendChild(btn);
  }

  colMap.append(headerBar, searchForm, searchFeedback, mapFrame, cursorBar, stationStrip);

  // =========================================================================
  // Right Column: Location & Planetary Information Panel
  // =========================================================================
  const colInspector = document.createElement('aside');
  colInspector.className = 'editorial-col col-telemetry earth-inspector';
  colInspector.setAttribute('aria-label', 'Location and Planetary Information');

  const stack = document.createElement('div');
  stack.className = 'telemetry-stack';

  // Location Info Section
  const locSec = document.createElement('section');
  locSec.className = 'telemetry-section';
  const locHeader = document.createElement('div');
  locHeader.className = 'section-header';
  locHeader.innerHTML = `<span class="mono-label">Location Telemetry</span>`;
  const locTag = createProvenanceTag('LOCAL', 'Bundled station / calculated solar time');
  locHeader.appendChild(locTag);

  const locBody = document.createElement('div');
  locBody.className = 'orbit-inspector-body';
  locSec.append(locHeader, locBody);

  // Planetary Reference Section
  const planetSec = document.createElement('section');
  planetSec.className = 'telemetry-section';
  const planetHeader = document.createElement('div');
  planetHeader.className = 'section-header';
  planetHeader.innerHTML = `<span class="mono-label">Planetary Reference</span>`;
  planetHeader.appendChild(createProvenanceTag('CALC', 'Real-time solar geometry'));

  const planetList = document.createElement('div');
  planetList.className = 'kv-list';
  planetList.innerHTML = `
    <div class="kv-row">
      <span class="kv-key">Subsolar Point</span>
      <span class="kv-val" data-field="subsolar">--</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Solar Declination</span>
      <span class="kv-val" data-field="declination">--</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Equatorial Radius</span>
      <span class="kv-val">6,378.1 km</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Axial Obliquity</span>
      <span class="kv-val">23.44°</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Map Projection</span>
      <span class="kv-val">Equirectangular WGS84</span>
    </div>
  `;
  planetSec.append(planetHeader, planetList);

  stack.append(locSec, planetSec);

  const navRow = document.createElement('div');
  navRow.className = 'staged-actions';
  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'staged-return';
  backBtn.textContent = '← Back';
  backBtn.addEventListener('click', ctx.onBack);

  const cmdBtn = document.createElement('button');
  cmdBtn.type = 'button';
  cmdBtn.className = 'staged-return staged-return--muted';
  cmdBtn.textContent = 'Return to Command';
  cmdBtn.addEventListener('click', ctx.onReturn);

  navRow.append(backBtn, cmdBtn);
  colInspector.append(stack, navRow);

  root.append(colMap, colInspector);
  container.replaceChildren(root);

  // =========================================================================
  // Update & Interaction Logic
  // =========================================================================
  function syncMarkers() {
    for (const [id, g] of stationMarkers.entries()) {
      const active = target.kind === 'station' && target.stationId === id;
      g.dataset.selected = String(active);
    }
    for (const [id, btn] of stationButtons.entries()) {
      const active = target.kind === 'station' && target.stationId === id;
      btn.setAttribute('aria-selected', String(active));
    }
    if (target.kind === 'station') {
      customPin.setAttribute('visibility', 'hidden');
    } else {
      const [px, py] = projectLonLat(target.lon, target.lat);
      customPin.setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)})`);
      customPin.setAttribute('visibility', 'visible');
    }
  }

  function renderLocationPanel(now) {
    const solar = computeSolarElevation(target.lat, target.lon, now);
    const localTime = target.tz
      ? formatZoneTime(now, target.tz)
      : formatSolarApproxTime(now, target.lon).time;
    const tzLabel = target.tz
      ? `${target.tz} (${formatZoneOffset(now, target.tz)})`
      : `${formatSolarApproxTime(now, target.lon).offset} (Approx)`;

    locTag.dataset.kind = target.kind === 'gps' ? 'LIVE' : target.kind === 'station' ? 'LOCAL' : 'CALC';
    locTag.textContent = locTag.dataset.kind;

    locBody.innerHTML = `
      <div class="orbit-body-heading">
        <h2 class="orbit-body-name">${target.name}</h2>
        <span class="mono-label">${target.region}</span>
      </div>
      <p class="orbit-body-summary">${target.notes}</p>
      <div class="kv-list">
        <div class="kv-row">
          <span class="kv-key">Coordinates</span>
          <span class="kv-val">${formatLatLon(target.lat, target.lon)}</span>
        </div>
        <div class="kv-row">
          <span class="kv-key">Local Time</span>
          <span class="kv-val" data-field="loc-time">${localTime}</span>
        </div>
        <div class="kv-row">
          <span class="kv-key">Time Zone</span>
          <span class="kv-val">${tzLabel}</span>
        </div>
        <div class="kv-row">
          <span class="kv-key">Solar Elevation</span>
          <span class="kv-val" data-field="loc-elev">${solar.elevDeg >= 0 ? '+' : ''}${solar.elevDeg.toFixed(1)}°</span>
        </div>
        <div class="kv-row">
          <span class="kv-key">Illumination</span>
          <span class="kv-val" data-field="loc-phase">${solar.phase}</span>
        </div>
      </div>
    `;
  }

  function updateSolarAndClock() {
    const now = new Date();
    const { nightPath, terminatorPath } = computeTerminatorPaths(now);
    const sol = computeSolarPosition(now);

    nightShade.setAttribute('d', nightPath);
    terminatorLine.setAttribute('d', terminatorPath);

    const [sx, sy] = projectLonLat(sol.subsolarLon, sol.subsolarLat);
    sunMarker.setAttribute('transform', `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);

    const utcEl = headerBar.querySelector('[data-field="earth-utc"]');
    if (utcEl) {
      const hh = String(now.getUTCHours()).padStart(2, '0');
      const mm = String(now.getUTCMinutes()).padStart(2, '0');
      const ss = String(now.getUTCSeconds()).padStart(2, '0');
      utcEl.textContent = `${hh}:${mm}:${ss} UTC`;
    }

    const subEl = planetList.querySelector('[data-field="subsolar"]');
    const decEl = planetList.querySelector('[data-field="declination"]');
    if (subEl) subEl.textContent = formatLatLon(sol.subsolarLat, sol.subsolarLon);
    if (decEl) decEl.textContent = `${sol.declDeg >= 0 ? '+' : ''}${sol.declDeg.toFixed(2)}°`;

    // Update live location clock & solar elevation
    const timeEl = locBody.querySelector('[data-field="loc-time"]');
    const elevEl = locBody.querySelector('[data-field="loc-elev"]');
    const phaseEl = locBody.querySelector('[data-field="loc-phase"]');
    if (timeEl) {
      timeEl.textContent = target.tz
        ? formatZoneTime(now, target.tz)
        : formatSolarApproxTime(now, target.lon).time;
    }
    if (elevEl && phaseEl) {
      const s = computeSolarElevation(target.lat, target.lon, now);
      elevEl.textContent = `${s.elevDeg >= 0 ? '+' : ''}${s.elevDeg.toFixed(1)}°`;
      phaseEl.textContent = s.phase;
    }
  }

  function selectStation(st) {
    searchFeedback.hidden = true;
    target = {
      kind: 'station',
      stationId: st.id,
      name: st.name,
      region: st.region,
      lat: st.lat,
      lon: st.lon,
      tz: st.tz,
      notes: st.notes
    };
    syncMarkers();
    renderLocationPanel(new Date());
  }

  function selectCoordinate(lat, lon, label = 'Pinned Coordinate', kind = 'custom', notes = 'User-selected map coordinate. Time zone approximated from solar meridian.') {
    searchFeedback.hidden = true;
    target = {
      kind,
      name: label,
      region: `${lat >= 0 ? 'Northern' : 'Southern'} · ${lon >= 0 ? 'Eastern' : 'Western'} Hemisphere`,
      lat,
      lon,
      tz: null,
      notes
    };
    syncMarkers();
    renderLocationPanel(new Date());
  }

  // Map pointer hover & click
  function svgCoordsFromEvent(e) {
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * MAP_W;
    const y = ((e.clientY - rect.top) / rect.height) * MAP_H;
    return unprojectXY(x, y);
  }

  const cursorValEl = cursorBar.querySelector('[data-field="cursor-coords"]');
  svg.addEventListener('pointermove', (e) => {
    const { lat, lon } = svgCoordsFromEvent(e);
    if (cursorValEl) cursorValEl.textContent = formatLatLon(lat, lon);
  });

  svg.addEventListener('pointerleave', () => {
    if (cursorValEl) cursorValEl.textContent = 'Hover map to sample';
  });

  svg.addEventListener('click', (e) => {
    const { lat, lon } = svgCoordsFromEvent(e);
    audio.playButtonClick();
    selectCoordinate(lat, lon);
    ctx.activity.record(`Earth pin set (${formatLatLon(lat, lon)})`, 'LOCAL');
  });

  // Coordinate / Station Search Form
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = searchInput.value.trim();
    if (!raw) return;

    // 1. Check matching bundled station by name or code
    const q = raw.toLowerCase();
    const stationMatch = EARTH_STATIONS.find(
      (s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase() === q
    );
    if (stationMatch) {
      selectStation(stationMatch);
      ctx.activity.record(`Earth located station ${stationMatch.name}`, 'LOCAL');
      return;
    }

    // 2. Parse "lat, lon" or "lat lon"
    const m = raw.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m) {
      const lat = Number(m[1]);
      const lon = Number(m[2]);
      if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
        selectCoordinate(lat, lon, 'Searched Coordinate');
        ctx.activity.record(`Earth located ${formatLatLon(lat, lon)}`, 'CALC');
        return;
      }
    }

    searchFeedback.textContent = 'Enter a station name (e.g. Tokyo) or valid lat, lon (-90..90, -180..180).';
    searchFeedback.hidden = false;
    audio.playError();
  });

  // Opt-in Browser GPS Fix
  gpsBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      searchFeedback.textContent = 'Geolocation API is not supported in this browser.';
      searchFeedback.hidden = false;
      return;
    }
    gpsBtn.textContent = 'Locating…';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        gpsBtn.textContent = 'GPS Fix';
        const { latitude, longitude, accuracy } = pos.coords;
        selectCoordinate(
          latitude,
          longitude,
          'Browser GPS Fix',
          'gps',
          `Live browser geolocation (±${Math.round(accuracy)} m reported accuracy).`
        );
        ctx.activity.record('Live browser geolocation acquired', 'LIVE');
        audio.playCommandConfirmation();
        notifications.push({
          title: 'Geolocation Acquired',
          message: `Earth module centered at ${formatLatLon(latitude, longitude)}.`,
          kind: 'LIVE'
        });
      },
      (err) => {
        gpsBtn.textContent = 'GPS Fix';
        searchFeedback.textContent = `Geolocation unavailable: ${err.message || 'Permission denied'}.`;
        searchFeedback.hidden = false;
      },
      { timeout: 8000 }
    );
  });

  syncMarkers();
  renderLocationPanel(new Date());
  updateSolarAndClock();
  const timer = setInterval(updateSolarAndClock, 1000);

  return () => {
    clearInterval(timer);
  };
}
