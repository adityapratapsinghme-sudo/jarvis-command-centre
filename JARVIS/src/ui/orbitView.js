import { audio } from '../core/audio.js';
import {
  MS_PER_DAY,
  SOLAR_BODIES,
  computeLongitudeDeg,
  daysSinceJ2000
} from '../core/orbitData.js';
import { preferences } from '../core/preferences.js';
import { createProvenanceTag } from '../core/provenance.js';

const SPEED_OPTIONS = [
  { label: '1d/s', daysPerSec: 1 },
  { label: '15d/s', daysPerSec: 15 },
  { label: '90d/s', daysPerSec: 90 },
  { label: '1yr/s', daysPerSec: 365.25 }
];

// Deterministic pseudo-random star field so stars stay fixed without flicker
function createStarField(count = 160) {
  const stars = [];
  let seed = 42197;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    stars.push({
      nx: rand(),
      ny: rand(),
      r: 0.45 + rand() * 0.85,
      alpha: 0.12 + rand() * 0.34
    });
  }
  return stars;
}

const STARS = createStarField(160);

/**
 * Render the 03 ORBIT interactive solar system exploration module.
 * @param {HTMLElement} container
 * @param {{
 *   activity: import('../core/telemetry.js').ActivityTracker,
 *   onReturn: () => void,
 *   onBack: () => void
 * }} ctx
 * @returns {() => void}
 */
export function renderOrbitView(container, ctx) {
  const root = document.createElement('section');
  root.className = 'orbit-canvas-layout';
  root.setAttribute('aria-label', 'Solar System Orrery');

  // State
  let selectedId = 'earth';
  let compareId = 'mars';
  let compareMode = false;
  let paused = preferences.get().reducedMotion;
  let speedIndex = 1; // 15d/s default
  let zoom = 1.0;
  let panX = 0;
  let panY = 0;
  let simDays = daysSinceJ2000();
  let hoveredId = null;

  // =========================================================================
  // Left / Main Orrery Area
  // =========================================================================
  const colStage = document.createElement('div');
  colStage.className = 'editorial-col orbit-stage-col';

  const stageHeader = document.createElement('div');
  stageHeader.className = 'orbit-header-bar';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'orbit-title-wrap';
  titleWrap.innerHTML = `
    <div class="briefing-eyebrow">
      <span class="eyebrow-tick"></span>
      <span class="mono-label">Subsystem 03 // Heliocentric Orrery</span>
    </div>
    <h1 class="staged-title">Solar System</h1>
  `;

  const headerMeta = document.createElement('div');
  headerMeta.className = 'orbit-epoch-meta';
  headerMeta.innerHTML = `
    <span class="mono-label">Epoch</span>
    <span class="mono-value orbit-epoch-val" data-field="epoch-date">----.--.--</span>
  `;
  headerMeta.appendChild(createProvenanceTag('CALC', 'J2000.0 Keplerian mean longitude approximation'));

  stageHeader.append(titleWrap, headerMeta);

  // Canvas Container
  const canvasFrame = document.createElement('div');
  canvasFrame.className = 'orbit-canvas-frame';

  const canvas = document.createElement('canvas');
  canvas.className = 'orbit-canvas';
  canvas.setAttribute('aria-label', 'Interactive solar system diagram');
  canvasFrame.appendChild(canvas);

  // Quick Body Selector Strip
  const bodyStrip = document.createElement('div');
  bodyStrip.className = 'orbit-body-strip';
  bodyStrip.setAttribute('role', 'tablist');
  bodyStrip.setAttribute('aria-label', 'Select celestial body');

  /** @type {Map<string, HTMLButtonElement>} */
  const bodyButtons = new Map();
  for (const body of SOLAR_BODIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'orbit-body-chip';
    btn.textContent = body.code;
    btn.title = `${body.name} — ${body.classification}`;
    btn.addEventListener('click', () => {
      audio.playButtonClick();
      selectBody(body.id);
    });
    bodyButtons.set(body.id, btn);
    bodyStrip.appendChild(btn);
  }

  // Controls Toolbar
  const toolbar = document.createElement('div');
  toolbar.className = 'orbit-toolbar';

  const leftControls = document.createElement('div');
  leftControls.className = 'orbit-control-group';

  const pauseBtn = document.createElement('button');
  pauseBtn.type = 'button';
  pauseBtn.className = 'sweep-trigger';
  pauseBtn.textContent = paused ? 'Resume' : 'Pause';
  pauseBtn.addEventListener('click', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    audio.playCommandExecution();
  });

  const speedSeg = document.createElement('div');
  speedSeg.className = 'setting-segmented';
  const speedButtons = SPEED_OPTIONS.map((opt, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'seg-btn';
    b.textContent = opt.label;
    b.setAttribute('aria-pressed', String(idx === speedIndex));
    b.addEventListener('click', () => {
      speedIndex = idx;
      speedButtons.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === idx)));
    });
    speedSeg.appendChild(b);
    return b;
  });

  leftControls.append(pauseBtn, speedSeg);

  const rightControls = document.createElement('div');
  rightControls.className = 'orbit-control-group';

  const zoomOutBtn = document.createElement('button');
  zoomOutBtn.type = 'button';
  zoomOutBtn.className = 'drawer-action-btn';
  zoomOutBtn.setAttribute('aria-label', 'Zoom out');
  zoomOutBtn.textContent = '−';
  zoomOutBtn.addEventListener('click', () => setZoom(zoom * 0.8));

  const zoomLabel = document.createElement('span');
  zoomLabel.className = 'mono-value orbit-zoom-readout';
  zoomLabel.textContent = '1.0×';

  const zoomInBtn = document.createElement('button');
  zoomInBtn.type = 'button';
  zoomInBtn.className = 'drawer-action-btn';
  zoomInBtn.setAttribute('aria-label', 'Zoom in');
  zoomInBtn.textContent = '+';
  zoomInBtn.addEventListener('click', () => setZoom(zoom * 1.25));

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'drawer-action-btn';
  resetBtn.textContent = 'Reset View';
  resetBtn.addEventListener('click', resetView);

  rightControls.append(zoomOutBtn, zoomLabel, zoomInBtn, resetBtn);
  toolbar.append(leftControls, rightControls);

  colStage.append(stageHeader, canvasFrame, bodyStrip, toolbar);

  // =========================================================================
  // Right Column: Planetary Inspector & Comparison Mode
  // =========================================================================
  const colInspector = document.createElement('aside');
  colInspector.className = 'editorial-col col-telemetry orbit-inspector';
  colInspector.setAttribute('aria-label', 'Planetary Inspector');

  const inspectorTop = document.createElement('div');
  inspectorTop.className = 'telemetry-stack';

  const inspHeader = document.createElement('div');
  inspHeader.className = 'section-header';
  inspHeader.innerHTML = `<span class="mono-label">Planetary Telemetry</span>`;

  const modeToggleBtn = document.createElement('button');
  modeToggleBtn.type = 'button';
  modeToggleBtn.className = 'drawer-action-btn';
  modeToggleBtn.textContent = 'Compare';
  modeToggleBtn.addEventListener('click', () => {
    compareMode = !compareMode;
    modeToggleBtn.setAttribute('aria-pressed', String(compareMode));
    modeToggleBtn.textContent = compareMode ? 'Single View' : 'Compare';
    audio.playCommandExecution();
    renderInspector();
  });
  inspHeader.appendChild(modeToggleBtn);

  const inspBody = document.createElement('div');
  inspBody.className = 'orbit-inspector-body';

  const navBackRow = document.createElement('div');
  navBackRow.className = 'staged-actions';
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

  navBackRow.append(backBtn, cmdBtn);
  inspectorTop.append(inspHeader, inspBody);
  colInspector.append(inspectorTop, navBackRow);

  root.append(colStage, colInspector);
  container.replaceChildren(root);

  // =========================================================================
  // Geometry, Canvas Rendering & Hit Testing
  // =========================================================================
  /** @type {Array<{ id: string, x: number, y: number, hitR: number }>} */
  let hitTargets = [];

  function setZoom(next) {
    zoom = Math.max(0.45, Math.min(2.8, Number(next.toFixed(2))));
    zoomLabel.textContent = `${zoom.toFixed(1)}×`;
  }

  function resetView() {
    zoom = 1.0;
    panX = 0;
    panY = 0;
    simDays = daysSinceJ2000();
    zoomLabel.textContent = '1.0×';
    audio.playCommandConfirmation();
    ctx.activity.record('Orrery view and epoch reset', 'LOCAL');
  }

  function selectBody(id) {
    selectedId = id;
    if (compareId === id) {
      compareId = id === 'earth' ? 'mars' : 'earth';
    }
    for (const [bid, btn] of bodyButtons.entries()) {
      btn.setAttribute('aria-selected', String(bid === id));
    }
    renderInspector();
  }

  function formatEpochDate(j2000Days) {
    const d = new Date(Date.UTC(2000, 0, 1, 12, 0, 0) + j2000Days * MS_PER_DAY);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day} UTC`;
  }

  function renderInspector() {
    const body = SOLAR_BODIES.find((b) => b.id === selectedId) || SOLAR_BODIES[3];

    if (!compareMode) {
      const lon = body.periodDays ? `${computeLongitudeDeg(body, simDays).toFixed(1)}°` : '0.0° (Origin)';
      inspBody.innerHTML = `
        <div class="orbit-body-heading">
          <div class="orbit-body-title-row">
            <span class="orbit-swatch" style="background:${body.color}"></span>
            <h2 class="orbit-body-name">${body.name}</h2>
          </div>
          <span class="mono-label">${body.classification}</span>
        </div>
        <p class="orbit-body-summary">${body.summary}</p>
        <div class="kv-list">
          <div class="kv-row">
            <span class="kv-key">Mean Diameter</span>
            <span class="kv-val">${body.diameterKm.toLocaleString('en-US')} km</span>
          </div>
          <div class="kv-row">
            <span class="kv-key">Distance from Sun</span>
            <span class="kv-val">${body.distanceAU === 0 ? '0 AU (Origin)' : `${body.distanceAU} AU (${body.distanceMKm}M km)`}</span>
          </div>
          <div class="kv-row">
            <span class="kv-key">Orbital Period</span>
            <span class="kv-val">${body.periodLabel}</span>
          </div>
          <div class="kv-row">
            <span class="kv-key">Rotation Period</span>
            <span class="kv-val">${body.rotationLabel}</span>
          </div>
          <div class="kv-row">
            <span class="kv-key">Surface Gravity</span>
            <span class="kv-val">${body.gravityMs2} m/s²</span>
          </div>
          <div class="kv-row">
            <span class="kv-key">Known Moons</span>
            <span class="kv-val">${body.moons}</span>
          </div>
          <div class="kv-row">
            <span class="kv-key">Temperature</span>
            <span class="kv-val">${body.tempC}</span>
          </div>
          <div class="kv-row">
            <span class="kv-key">J2000 Longitude</span>
            <span class="kv-val" data-field="insp-lon">${lon}</span>
          </div>
        </div>
      `;
      return;
    }

    // Comparison Mode
    const other = SOLAR_BODIES.find((b) => b.id === compareId) || SOLAR_BODIES[4];
    const maxDiam = Math.max(body.diameterKm, other.diameterKm);
    const pctA = Math.max(4, Math.round((body.diameterKm / maxDiam) * 100));
    const pctB = Math.max(4, Math.round((other.diameterKm / maxDiam) * 100));
    const ratio = (body.diameterKm / other.diameterKm).toFixed(2);

    inspBody.innerHTML = `
      <div class="compare-header">
        <div class="compare-pair">
          <span class="mono-label">Comparing</span>
          <div class="compare-names">
            <span>${body.name}</span>
            <span class="mono-label">vs</span>
            <select class="compare-select" aria-label="Select comparison body">
              ${SOLAR_BODIES.filter((b) => b.id !== body.id)
                .map(
                  (b) =>
                    `<option value="${b.id}" ${b.id === other.id ? 'selected' : ''}>${b.name}</option>`
                )
                .join('')}
            </select>
          </div>
        </div>
      </div>

      <div class="compare-scale-block">
        <div class="chart-caption">
          <span class="mono-label">Diameter Scale</span>
          <span class="mono-value chart-stats">${ratio}× ${other.code}</span>
        </div>
        <div class="compare-bar-row">
          <span class="mono-label">${body.code}</span>
          <div class="compare-track"><div class="compare-fill" style="width:${pctA}%; background:${body.color}"></div></div>
          <span class="mono-value compare-num">${body.diameterKm.toLocaleString('en-US')} km</span>
        </div>
        <div class="compare-bar-row">
          <span class="mono-label">${other.code}</span>
          <div class="compare-track"><div class="compare-fill" style="width:${pctB}%; background:${other.color}"></div></div>
          <span class="mono-value compare-num">${other.diameterKm.toLocaleString('en-US')} km</span>
        </div>
      </div>

      <div class="kv-list">
        <div class="kv-row">
          <span class="kv-key">Distance (AU)</span>
          <span class="kv-val">${body.distanceAU} vs ${other.distanceAU}</span>
        </div>
        <div class="kv-row">
          <span class="kv-key">Orbital Period</span>
          <span class="kv-val">${body.periodLabel} vs ${other.periodLabel}</span>
        </div>
        <div class="kv-row">
          <span class="kv-key">Gravity (m/s²)</span>
          <span class="kv-val">${body.gravityMs2} vs ${other.gravityMs2}</span>
        </div>
        <div class="kv-row">
          <span class="kv-key">Known Moons</span>
          <span class="kv-val">${body.moons} vs ${other.moons}</span>
        </div>
      </div>
    `;

    const sel = inspBody.querySelector('.compare-select');
    if (sel) {
      sel.addEventListener('change', (e) => {
        compareId = e.target.value;
        renderInspector();
      });
    }
  }

  function drawOrrery() {
    const rect = canvasFrame.getBoundingClientRect();
    const w = Math.max(260, Math.floor(rect.width));
    const h = Math.max(260, Math.floor(rect.height));
    const dpr = window.devicePixelRatio || 1;

    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Deep astronomical backdrop
    const cx = w / 2 + panX;
    const cy = h / 2 + panY;

    const bg = g.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#0a111a');
    bg.addColorStop(0.55, '#06090e');
    bg.addColorStop(1, '#040609');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    // 2. Subtle fixed star field
    for (const st of STARS) {
      g.fillStyle = `rgba(215, 228, 244, ${st.alpha})`;
      g.beginPath();
      g.arc(st.nx * w, st.ny * h, st.r, 0, Math.PI * 2);
      g.fill();
    }

    // 3. Coordinate crosshairs centered on Sol
    g.strokeStyle = 'rgba(168, 198, 228, 0.06)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(cx - w, cy);
    g.lineTo(cx + w, cy);
    g.moveTo(cx, cy - h);
    g.lineTo(cx, cy + h);
    g.stroke();

    const maxOrbitR = Math.min(w, h) * 0.44 * zoom;
    const minOrbitR = Math.max(24, maxOrbitR * 0.14);

    // Subtle asteroid belt band between Mars (idx 4) and Jupiter (idx 5)
    const rMars = minOrbitR + ((4 - 1) / 7) * (maxOrbitR - minOrbitR);
    const rJup = minOrbitR + ((5 - 1) / 7) * (maxOrbitR - minOrbitR);
    const rBelt = (rMars + rJup) / 2;
    g.save();
    g.strokeStyle = 'rgba(168, 198, 228, 0.09)';
    g.setLineDash([1.5, 5]);
    g.beginPath();
    g.arc(cx, cy, rBelt, 0, Math.PI * 2);
    g.stroke();
    g.restore();

    hitTargets = [];
    const accent =
      getComputedStyle(document.documentElement).getPropertyValue('--accent-cyan').trim() || '#66c7e2';

    // 4. Orbital paths + planets
    for (const body of SOLAR_BODIES) {
      if (body.orbitIndex === 0) {
        // Sun
        const sunR = body.visualRadius * Math.min(1.35, Math.max(0.75, zoom));
        const isSel = selectedId === 'sun';
        const isHov = hoveredId === 'sun';

        // Restrained corona
        const corona = g.createRadialGradient(cx, cy, sunR * 0.4, cx, cy, sunR * 2.5);
        corona.addColorStop(0, 'rgba(230, 184, 106, 0.34)');
        corona.addColorStop(0.6, 'rgba(230, 184, 106, 0.07)');
        corona.addColorStop(1, 'rgba(230, 184, 106, 0)');
        g.fillStyle = corona;
        g.beginPath();
        g.arc(cx, cy, sunR * 2.5, 0, Math.PI * 2);
        g.fill();

        g.fillStyle = body.color;
        g.beginPath();
        g.arc(cx, cy, sunR, 0, Math.PI * 2);
        g.fill();

        if (isSel || isHov) {
          g.strokeStyle = isSel ? accent : 'rgba(237, 243, 249, 0.5)';
          g.lineWidth = 1.25;
          g.beginPath();
          g.arc(cx, cy, sunR + 5, 0, Math.PI * 2);
          g.stroke();
        }

        hitTargets.push({ id: 'sun', x: cx, y: cy, hitR: Math.max(18, sunR + 6) });
        continue;
      }

      const orbitR = minOrbitR + ((body.orbitIndex - 1) / 7) * (maxOrbitR - minOrbitR);
      const isSel = selectedId === body.id;
      const isHov = hoveredId === body.id;

      // Orbit ring
      g.strokeStyle = isSel
        ? 'rgba(102, 199, 226, 0.42)'
        : isHov
        ? 'rgba(168, 198, 228, 0.28)'
        : 'rgba(168, 198, 228, 0.11)';
      g.lineWidth = isSel ? 1.25 : 1;
      g.beginPath();
      g.arc(cx, cy, orbitR, 0, Math.PI * 2);
      g.stroke();

      // Planet position
      const lonDeg = computeLongitudeDeg(body, simDays);
      const rad = (lonDeg * Math.PI) / 180;
      const px = cx + orbitR * Math.cos(rad);
      const py = cy + orbitR * Math.sin(rad);
      const pr = body.visualRadius * Math.min(1.4, Math.max(0.75, zoom * 0.92));

      // Saturn's ring
      if (body.hasRings) {
        g.save();
        g.translate(px, py);
        g.rotate(-0.38);
        g.strokeStyle = 'rgba(210, 194, 157, 0.55)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.ellipse(0, 0, pr * 2.15, pr * 0.62, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }

      // Planet body
      g.fillStyle = body.color;
      g.beginPath();
      g.arc(px, py, pr, 0, Math.PI * 2);
      g.fill();

      // Selection reticle
      if (isSel || isHov) {
        g.strokeStyle = isSel ? accent : 'rgba(237, 243, 249, 0.5)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.arc(px, py, pr + 5, 0, Math.PI * 2);
        g.stroke();
      }

      // Crisp label
      g.font = '500 10px "IBM Plex Mono", monospace';
      g.fillStyle = isSel ? '#edf3f9' : 'rgba(165, 180, 198, 0.78)';
      g.fillText(zoom > 1.25 || isSel ? body.name.toUpperCase() : body.code, px + pr + 7, py + 3);

      hitTargets.push({ id: body.id, x: px, y: py, hitR: Math.max(16, pr + 8) });
    }
  }

  // =========================================================================
  // Pointer Interaction (Select, Hover, Pan, Wheel Zoom)
  // =========================================================================
  let dragging = false;
  let dragMoved = false;
  let lastPointer = { x: 0, y: 0 };

  function getLocalPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function findHit(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const t of hitTargets) {
      const d = Math.hypot(x - t.x, y - t.y);
      if (d <= t.hitR && d < bestDist) {
        best = t.id;
        bestDist = d;
      }
    }
    return best;
  }

  function onPointerDown(e) {
    dragging = true;
    dragMoved = false;
    lastPointer = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e) {
    if (dragging) {
      const dx = e.clientX - lastPointer.x;
      const dy = e.clientY - lastPointer.y;
      if (Math.hypot(dx, dy) > 3) dragMoved = true;
      panX += dx;
      panY += dy;
      lastPointer = { x: e.clientX, y: e.clientY };
      return;
    }
    const pos = getLocalPos(e);
    hoveredId = findHit(pos.x, pos.y);
    canvas.style.cursor = hoveredId ? 'pointer' : 'grab';
  }

  function onPointerUp(e) {
    if (!dragging) return;
    dragging = false;
    canvas.releasePointerCapture(e.pointerId);
    if (!dragMoved) {
      const pos = getLocalPos(e);
      const hit = findHit(pos.x, pos.y);
      if (hit) {
        audio.playButtonClick();
        selectBody(hit);
      }
    }
  }

  function onWheel(e) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom(zoom * factor);
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  // =========================================================================
  // Animation Loop
  // =========================================================================
  let lastTs = performance.now();
  let rafId = 0;
  let destroyed = false;
  const epochEl = stageHeader.querySelector('[data-field="epoch-date"]');

  function tick(now) {
    if (destroyed) return;
    const dt = Math.min((now - lastTs) / 1000, 0.08);
    lastTs = now;

    if (!document.hidden && !paused) {
      simDays += dt * SPEED_OPTIONS[speedIndex].daysPerSec;
    }

    drawOrrery();

    if (epochEl) {
      epochEl.textContent = formatEpochDate(simDays);
    }
    if (!compareMode) {
      const lonEl = inspBody.querySelector('[data-field="insp-lon"]');
      const body = SOLAR_BODIES.find((b) => b.id === selectedId);
      if (lonEl && body && body.periodDays) {
        lonEl.textContent = `${computeLongitudeDeg(body, simDays).toFixed(1)}°`;
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  selectBody('earth');
  rafId = requestAnimationFrame(tick);

  return () => {
    destroyed = true;
    cancelAnimationFrame(rafId);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('wheel', onWheel);
  };
}
