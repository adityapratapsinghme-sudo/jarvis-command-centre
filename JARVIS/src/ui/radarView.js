import { audio } from '../core/audio.js';
import { createProvenanceTag } from '../core/provenance.js';
import { formatTime } from '../core/telemetry.js';
import { preferences } from '../core/preferences.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SIZE = 440;
const CX = SIZE / 2;
const CY = SIZE / 2;
const MAX_R = 182;

const RANGE_OPTIONS = [50, 100, 250, 500]; // km
const SPEED_OPTIONS = [
  { label: '6 RPM', rpm: 6 },
  { label: '12 RPM', rpm: 12 },
  { label: '24 RPM', rpm: 24 },
  { label: '40 RPM', rpm: 40 }
];

const SIM_CLASSES = [
  'Calibration Beacon',
  'Atmospheric Echo',
  'Test Transponder',
  'Surface Buoy'
];

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function describeSector(cx, cy, r, startDeg, endDeg) {
  const rad = Math.PI / 180;
  const x1 = cx + r * Math.cos((startDeg - 90) * rad);
  const y1 = cy + r * Math.sin((startDeg - 90) * rad);
  const x2 = cx + r * Math.cos((endDeg - 90) * rad);
  const y2 = cy + r * Math.sin((endDeg - 90) * rad);
  return `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

/**
 * Render the 05 RADAR interactive scanning simulation (#/radar).
 * @param {HTMLElement} container
 * @param {{
 *   activity: import('../core/telemetry.js').ActivityTracker,
 *   onReturn: () => void,
 *   onBack: () => void
 * }} ctx
 * @returns {() => void}
 */
export function renderRadarView(container, ctx) {
  const root = document.createElement('section');
  root.className = 'radar-canvas-layout';
  root.setAttribute('aria-label', 'Simulated Radar Instrumentation');

  // State
  let scanning = !preferences.get().reducedMotion;
  let rpmIndex = 1; // 12 RPM
  let rangeIndex = 1; // 100 km
  let sweepDeg = 28;
  let nextSeq = 4;

  /** @type {Array<{ id: string, label: string, bearingDeg: number, rangeKm: number, kind: string, rcs: number, lastPingDeg: number, lastSwept: string | null, glow: number }>} */
  let targets = [
    {
      id: 'TGT-01',
      label: 'TGT-01',
      bearingDeg: 44.0,
      rangeKm: 42.5,
      kind: 'Calibration Beacon',
      rcs: 0.88,
      lastPingDeg: 28,
      lastSwept: null,
      glow: 0.7
    },
    {
      id: 'TGT-02',
      label: 'TGT-02',
      bearingDeg: 158.0,
      rangeKm: 74.0,
      kind: 'Atmospheric Echo',
      rcs: 0.62,
      lastPingDeg: 28,
      lastSwept: null,
      glow: 0.45
    },
    {
      id: 'TGT-03',
      label: 'TGT-03',
      bearingDeg: 286.0,
      rangeKm: 58.0,
      kind: 'Test Transponder',
      rcs: 0.78,
      lastPingDeg: 28,
      lastSwept: null,
      glow: 0.55
    }
  ];

  let selectedId = 'TGT-01';
  /** @type {Array<{ time: string, text: string }>} */
  let detections = [];

  // =========================================================================
  // Left / Main Radar Display Column
  // =========================================================================
  const colRadar = document.createElement('div');
  colRadar.className = 'editorial-col radar-stage-col';

  const headerBar = document.createElement('div');
  headerBar.className = 'orbit-header-bar';
  headerBar.innerHTML = `
    <div class="orbit-title-wrap">
      <div class="briefing-eyebrow">
        <span class="eyebrow-tick"></span>
        <span class="mono-label">Subsystem 05 // Range-Bearing Simulation</span>
      </div>
      <h1 class="staged-title">Radar Simulation</h1>
    </div>
  `;

  const simMeta = document.createElement('div');
  simMeta.className = 'orbit-epoch-meta';
  simMeta.innerHTML = `
    <span class="mono-label">Bearing</span>
    <span class="mono-value orbit-epoch-val" data-field="sweep-deg">028.0°</span>
  `;
  simMeta.appendChild(
    createProvenanceTag('SIM', 'Simulated contacts only — not live tracking or surveillance')
  );
  headerBar.appendChild(simMeta);

  // SVG Radar Aperture
  const radarFrame = document.createElement('div');
  radarFrame.className = 'radar-svg-frame';

  const svg = svgEl('svg', {
    class: 'radar-svg',
    viewBox: `0 0 ${SIZE} ${SIZE}`,
    role: 'img',
    'aria-label': 'Interactive circular radar simulation display'
  });

  const defs = svgEl('defs');
  const sweepGrad = svgEl('linearGradient', {
    id: 'radar-sweep-grad',
    x1: '0',
    y1: '0',
    x2: '1',
    y2: '0'
  });
  sweepGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#66c7e2', 'stop-opacity': '0.0' }));
  sweepGrad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#66c7e2', 'stop-opacity': '0.18' }));
  defs.appendChild(sweepGrad);
  svg.appendChild(defs);

  // Crosshairs
  const crossGroup = svgEl('g', { stroke: 'rgba(168, 198, 228, 0.09)', 'stroke-width': 1 });
  crossGroup.appendChild(svgEl('line', { x1: CX - MAX_R, y1: CY, x2: CX + MAX_R, y2: CY }));
  crossGroup.appendChild(svgEl('line', { x1: CX, y1: CY - MAX_R, x2: CX, y2: CY + MAX_R }));
  svg.appendChild(crossGroup);

  // Concentric range rings & labels
  const ringsGroup = svgEl('g');
  const ringLabels = [];
  for (let i = 1; i <= 4; i++) {
    const r = (MAX_R * i) / 4;
    ringsGroup.appendChild(
      svgEl('circle', {
        cx: CX,
        cy: CY,
        r: r.toFixed(1),
        fill: 'none',
        stroke: i === 4 ? 'rgba(168, 198, 228, 0.22)' : 'rgba(168, 198, 228, 0.1)',
        'stroke-width': 1
      })
    );
    const lbl = svgEl('text', {
      x: CX + 4,
      y: (CY - r + 11).toFixed(1),
      fill: 'rgba(165, 180, 198, 0.58)',
      'font-family': 'IBM Plex Mono, monospace',
      'font-size': '9'
    });
    ringsGroup.appendChild(lbl);
    ringLabels.push(lbl);
  }
  svg.appendChild(ringsGroup);

  // Azimuth ticks & cardinal labels
  const ticksGroup = svgEl('g');
  for (let deg = 0; deg < 360; deg += 5) {
    const isCard = deg % 90 === 0;
    const isMaj = deg % 30 === 0;
    const rIn = isCard ? MAX_R - 10 : isMaj ? MAX_R - 6 : MAX_R - 3;
    const rad = ((deg - 90) * Math.PI) / 180;
    ticksGroup.appendChild(
      svgEl('line', {
        x1: (CX + rIn * Math.cos(rad)).toFixed(1),
        y1: (CY + rIn * Math.sin(rad)).toFixed(1),
        x2: (CX + MAX_R * Math.cos(rad)).toFixed(1),
        y2: (CY + MAX_R * Math.sin(rad)).toFixed(1),
        stroke: isCard ? 'rgba(102, 199, 226, 0.45)' : 'rgba(168, 198, 228, 0.16)',
        'stroke-width': isCard ? 1.2 : 0.8
      })
    );
    if (isCard) {
      const lr = MAX_R + 14;
      const t = svgEl('text', {
        x: (CX + lr * Math.cos(rad)).toFixed(1),
        y: (CY + lr * Math.sin(rad) + 3.5).toFixed(1),
        'text-anchor': 'middle',
        fill: 'rgba(165, 180, 198, 0.72)',
        'font-family': 'IBM Plex Mono, monospace',
        'font-size': '10'
      });
      t.textContent = String(deg).padStart(3, '0');
      ticksGroup.appendChild(t);
    }
  }
  svg.appendChild(ticksGroup);

  // Sweep Sector + Leading Line
  const sweepGroup = svgEl('g', { transform: `rotate(${sweepDeg} ${CX} ${CY})` });
  sweepGroup.appendChild(
    svgEl('path', {
      d: describeSector(CX, CY, MAX_R, -34, 0),
      fill: 'url(#radar-sweep-grad)'
    })
  );
  sweepGroup.appendChild(
    svgEl('line', {
      x1: CX,
      y1: CY,
      x2: CX,
      y2: CY - MAX_R,
      stroke: 'var(--accent-cyan)',
      'stroke-width': 1.4
    })
  );
  svg.appendChild(sweepGroup);

  // Targets Layer
  const targetsGroup = svgEl('g');
  svg.appendChild(targetsGroup);

  // Center Origin Dot
  svg.appendChild(svgEl('circle', { cx: CX, cy: CY, r: 2.5, fill: 'var(--accent-cyan)' }));

  radarFrame.appendChild(svg);

  // Controls Toolbar
  const toolbar = document.createElement('div');
  toolbar.className = 'orbit-toolbar';

  const leftControls = document.createElement('div');
  leftControls.className = 'orbit-control-group';

  const scanBtn = document.createElement('button');
  scanBtn.type = 'button';
  scanBtn.className = 'sweep-trigger';
  scanBtn.textContent = scanning ? 'Stop Scan' : 'Start Scan';
  scanBtn.addEventListener('click', () => {
    scanning = !scanning;
    scanBtn.textContent = scanning ? 'Stop Scan' : 'Start Scan';
    if (scanning) {
      audio.playRadarActivation();
      ctx.activity.record('Radar sweep activated', 'SIM');
    } else {
      audio.playCommandExecution();
      ctx.activity.record('Radar sweep halted', 'SIM');
    }
  });

  const speedSeg = document.createElement('div');
  speedSeg.className = 'setting-segmented';
  const speedBtns = SPEED_OPTIONS.map((opt, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'seg-btn';
    b.textContent = opt.label;
    b.setAttribute('aria-pressed', String(idx === rpmIndex));
    b.addEventListener('click', () => {
      rpmIndex = idx;
      speedBtns.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === idx)));
      audio.playButtonClick();
    });
    speedSeg.appendChild(b);
    return b;
  });

  leftControls.append(scanBtn, speedSeg);

  const rightControls = document.createElement('div');
  rightControls.className = 'orbit-control-group';

  const rangeSeg = document.createElement('div');
  rangeSeg.className = 'setting-segmented';
  const rangeBtns = RANGE_OPTIONS.map((km, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'seg-btn';
    b.textContent = `${km}km`;
    b.setAttribute('aria-pressed', String(idx === rangeIndex));
    b.addEventListener('click', () => {
      rangeIndex = idx;
      rangeBtns.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === idx)));
      syncRangeLabels();
      renderTargetsLayer();
      renderInspector();
      audio.playButtonClick();
    });
    rangeSeg.appendChild(b);
    return b;
  });

  const addRandBtn = document.createElement('button');
  addRandBtn.type = 'button';
  addRandBtn.className = 'drawer-action-btn';
  addRandBtn.textContent = '+ Target';
  addRandBtn.addEventListener('click', addRandomTarget);

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'drawer-action-btn';
  clearBtn.textContent = 'Clear';
  clearBtn.addEventListener('click', clearRadar);

  rightControls.append(rangeSeg, addRandBtn, clearBtn);
  toolbar.append(leftControls, rightControls);

  const hintBar = document.createElement('div');
  hintBar.className = 'earth-cursor-bar';
  hintBar.innerHTML = `
    <span class="mono-label">Click radar aperture to place simulated contact</span>
    <span class="mono-label">Simulated scientific instrumentation</span>
  `;

  colRadar.append(headerBar, radarFrame, hintBar, toolbar);

  // =========================================================================
  // Right Column: Target Inspector, Signal Intensity & Detection History
  // =========================================================================
  const colInspector = document.createElement('aside');
  colInspector.className = 'editorial-col col-telemetry radar-inspector';
  colInspector.setAttribute('aria-label', 'Radar Target Telemetry');

  const stack = document.createElement('div');
  stack.className = 'telemetry-stack';

  // 1. Target List Chips
  const listSec = document.createElement('section');
  listSec.className = 'telemetry-section';
  const listHeader = document.createElement('div');
  listHeader.className = 'section-header';
  listHeader.innerHTML = `<span class="mono-label">Simulated Contacts</span>`;
  listHeader.appendChild(createProvenanceTag('SIM', 'User-placed or procedural contacts'));
  const targetChipStrip = document.createElement('div');
  targetChipStrip.className = 'orbit-body-strip';
  listSec.append(listHeader, targetChipStrip);

  // 2. Selected Target Inspector + Signal Intensity
  const tgtSec = document.createElement('section');
  tgtSec.className = 'telemetry-section';
  const tgtHeader = document.createElement('div');
  tgtHeader.className = 'section-header';
  tgtHeader.innerHTML = `<span class="mono-label">Target Telemetry</span>`;
  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'drawer-action-btn';
  removeBtn.textContent = 'Remove';
  removeBtn.addEventListener('click', removeSelectedTarget);
  tgtHeader.appendChild(removeBtn);

  const tgtBody = document.createElement('div');
  tgtBody.className = 'orbit-inspector-body';
  tgtSec.append(tgtHeader, tgtBody);

  // 3. Detection History
  const histSec = document.createElement('section');
  histSec.className = 'telemetry-section';
  const histHeader = document.createElement('div');
  histHeader.className = 'section-header';
  histHeader.innerHTML = `<span class="mono-label">Detection History</span>`;
  histHeader.appendChild(createProvenanceTag('SIM', 'Sweep echo log'));
  const histList = document.createElement('ul');
  histList.className = 'activity-list';
  histSec.append(histHeader, histList);

  stack.append(listSec, tgtSec, histSec);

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

  root.append(colRadar, colInspector);
  container.replaceChildren(root);

  // =========================================================================
  // Rendering & Interaction Helpers
  // =========================================================================
  function currentMaxKm() {
    return RANGE_OPTIONS[rangeIndex];
  }

  function syncRangeLabels() {
    const maxKm = currentMaxKm();
    ringLabels.forEach((lbl, idx) => {
      lbl.textContent = `${Math.round((maxKm * (idx + 1)) / 4)} km`;
    });
  }

  function computeSignalStrength(t) {
    const maxKm = currentMaxKm();
    if (t.rangeKm > maxKm) return 0;
    const distFactor = 1 - (t.rangeKm / maxKm) * 0.58;
    return Math.max(8, Math.min(99, Math.round(t.rcs * distFactor * 100)));
  }

  /** @type {Map<string, SVGGElement>} */
  const targetElements = new Map();

  function renderTargetsLayer() {
    targetsGroup.replaceChildren();
    targetElements.clear();
    const maxKm = currentMaxKm();

    for (const t of targets) {
      if (t.rangeKm > maxKm) continue;
      const r = (t.rangeKm / maxKm) * MAX_R;
      const rad = ((t.bearingDeg - 90) * Math.PI) / 180;
      const x = CX + r * Math.cos(rad);
      const y = CY + r * Math.sin(rad);
      const isSel = t.id === selectedId;

      const g = svgEl('g', {
        class: 'radar-target-node',
        transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`,
        'data-selected': String(isSel)
      });

      const hit = svgEl('circle', { r: 12, fill: 'transparent' });
      const pulse = svgEl('circle', {
        class: 'radar-ping-ring',
        r: 6,
        fill: 'none',
        stroke: 'var(--accent-cyan)',
        'stroke-width': 1,
        opacity: t.glow.toFixed(2)
      });
      const selRing = svgEl('circle', {
        r: 8,
        fill: 'none',
        stroke: isSel ? 'var(--accent-cyan)' : 'transparent',
        'stroke-width': 1
      });
      const dot = svgEl('circle', {
        r: 2.8,
        fill: isSel ? '#edf3f9' : 'var(--accent-cyan)',
        opacity: Math.max(0.35, t.glow).toFixed(2)
      });
      const label = svgEl('text', {
        x: 7,
        y: -5,
        fill: isSel ? '#edf3f9' : 'rgba(165, 180, 198, 0.78)',
        'font-family': 'IBM Plex Mono, monospace',
        'font-size': '8.5'
      });
      label.textContent = t.label;

      g.append(hit, pulse, selRing, dot, label);
      g.addEventListener('click', (e) => {
        e.stopPropagation();
        selectedId = t.id;
        audio.playButtonClick();
        renderAllMeta();
      });

      targetsGroup.appendChild(g);
      targetElements.set(t.id, g);
    }
  }

  function renderChipStrip() {
    if (targets.length === 0) {
      targetChipStrip.innerHTML = `<span class="mono-label">No active contacts</span>`;
      return;
    }
    targetChipStrip.replaceChildren(
      ...targets.map((t) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'orbit-body-chip';
        b.textContent = t.label;
        b.setAttribute('aria-selected', String(t.id === selectedId));
        b.addEventListener('click', () => {
          selectedId = t.id;
          audio.playButtonClick();
          renderAllMeta();
        });
        return b;
      })
    );
  }

  function renderInspector() {
    const t = targets.find((x) => x.id === selectedId) || null;
    removeBtn.disabled = !t;

    if (!t) {
      tgtBody.innerHTML = `<p class="orbit-body-summary">No contact selected. Click the radar display or press <strong>+ Target</strong> to place a simulated contact.</p>`;
      return;
    }

    const sig = computeSignalStrength(t);
    const inRange = t.rangeKm <= currentMaxKm();
    const sigDbm = inRange ? `${(-105 + sig * 0.65).toFixed(1)} dBm` : 'Out of range';

    tgtBody.innerHTML = `
      <div class="orbit-body-heading">
        <h2 class="orbit-body-name">${t.label}</h2>
        <span class="mono-label">${t.kind} · SIMULATED</span>
      </div>
      <div class="compare-scale-block">
        <div class="chart-caption">
          <span class="mono-label">Signal Intensity</span>
          <span class="mono-value chart-stats">${sig}% (${sigDbm})</span>
        </div>
        <div class="compare-track">
          <div class="compare-fill" style="width:${sig}%; background: var(--accent-cyan)"></div>
        </div>
      </div>
      <div class="kv-list">
        <div class="kv-row">
          <span class="kv-key">Bearing</span>
          <span class="kv-val">${t.bearingDeg.toFixed(1)}°</span>
        </div>
        <div class="kv-row">
          <span class="kv-key">Range</span>
          <span class="kv-val">${t.rangeKm.toFixed(1)} km ${inRange ? '' : '(Beyond scale)'}</span>
        </div>
        <div class="kv-row">
          <span class="kv-key">Last Swept</span>
          <span class="kv-val">${t.lastSwept || 'Pending sweep'}</span>
        </div>
      </div>
    `;
  }

  function renderHistory() {
    if (detections.length === 0) {
      histList.innerHTML = `<li class="mono-label">Awaiting sweep returns…</li>`;
      return;
    }
    histList.replaceChildren(
      ...detections.slice(0, 5).map((d) => {
        const li = document.createElement('li');
        li.className = 'activity-item';
        li.innerHTML = `
          <span class="activity-time">${d.time}</span>
          <span class="activity-msg">${d.text}</span>
        `;
        li.appendChild(createProvenanceTag('SIM'));
        return li;
      })
    );
  }

  function renderAllMeta() {
    renderChipStrip();
    renderTargetsLayer();
    renderInspector();
    renderHistory();
  }

  function addTargetAt(bearingDeg, rangeKm) {
    const id = `TGT-${String(nextSeq++).padStart(2, '0')}`;
    const kind = SIM_CLASSES[(nextSeq + targets.length) % SIM_CLASSES.length];
    const target = {
      id,
      label: id,
      bearingDeg: Number(bearingDeg.toFixed(1)),
      rangeKm: Number(rangeKm.toFixed(1)),
      kind,
      rcs: 0.55 + Math.random() * 0.4,
      lastPingDeg: sweepDeg,
      lastSwept: null,
      glow: 0.9
    };
    targets.push(target);
    selectedId = id;
    audio.playTargetDetection();
    ctx.activity.record(`Simulated radar contact ${id} added`, 'SIM');
    renderAllMeta();
  }

  function addRandomTarget() {
    const bearing = Math.random() * 360;
    const range = (0.18 + Math.random() * 0.74) * currentMaxKm();
    addTargetAt(bearing, range);
  }

  function removeSelectedTarget() {
    if (!selectedId) return;
    const removed = selectedId;
    targets = targets.filter((t) => t.id !== removed);
    selectedId = targets[0]?.id || null;
    audio.playCommandExecution();
    ctx.activity.record(`Simulated radar contact ${removed} removed`, 'SIM');
    renderAllMeta();
  }

  function clearRadar() {
    targets = [];
    detections = [];
    selectedId = null;
    audio.playCommandExecution();
    ctx.activity.record('Radar display cleared', 'SIM');
    renderAllMeta();
  }

  // Click radar SVG to add target at exact bearing & range
  svg.addEventListener('click', (e) => {
    const rect = svg.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * SIZE;
    const sy = ((e.clientY - rect.top) / rect.height) * SIZE;
    const dx = sx - CX;
    const dy = sy - CY;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_R || dist < 6) return;

    const bearing = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;
    const rangeKm = (dist / MAX_R) * currentMaxKm();
    addTargetAt(bearing, rangeKm);
  });

  // =========================================================================
  // Sweep Animation Loop
  // =========================================================================
  let lastTs = performance.now();
  let rafId = 0;
  let destroyed = false;
  const sweepDegEl = headerBar.querySelector('[data-field="sweep-deg"]');

  function tick(now) {
    if (destroyed) return;
    const dt = Math.min((now - lastTs) / 1000, 0.08);
    lastTs = now;

    if (!document.hidden && scanning) {
      const degPerSec = (SPEED_OPTIONS[rpmIndex].rpm * 360) / 60;
      const prevDeg = sweepDeg;
      sweepDeg = (sweepDeg + degPerSec * dt) % 360;
      sweepGroup.setAttribute('transform', `rotate(${sweepDeg.toFixed(1)} ${CX} ${CY})`);
      if (sweepDegEl) sweepDegEl.textContent = `${sweepDeg.toFixed(1).padStart(5, '0')}°`;

      const maxKm = currentMaxKm();
      let pinged = false;

      for (const t of targets) {
        // Decay echo glow smoothly
        t.glow = Math.max(0.22, t.glow - dt * 0.25);

        if (t.rangeKm <= maxKm) {
          const crossed =
            prevDeg <= sweepDeg
              ? t.bearingDeg >= prevDeg && t.bearingDeg < sweepDeg
              : t.bearingDeg >= prevDeg || t.bearingDeg < sweepDeg;

          if (crossed) {
            t.glow = 1.0;
            const use24 = preferences.get().clockFormat === '24h';
            const timeStr = formatTime(new Date(), use24);
            t.lastSwept = timeStr;
            detections.unshift({
              time: timeStr,
              text: `${t.label} @ ${t.bearingDeg.toFixed(0)}° / ${t.rangeKm.toFixed(1)} km`
            });
            detections = detections.slice(0, 12);
            pinged = true;
          }
        }

        const el = targetElements.get(t.id);
        if (el) {
          const ring = el.querySelector('.radar-ping-ring');
          if (ring) {
            ring.setAttribute('opacity', t.glow.toFixed(2));
            ring.setAttribute('r', (6 + (1 - t.glow) * 6).toFixed(1));
          }
        }
      }

      if (pinged) {
        audio.playTargetDetection();
        renderHistory();
        if (selectedId) renderInspector();
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  syncRangeLabels();
  renderAllMeta();
  rafId = requestAnimationFrame(tick);

  return () => {
    destroyed = true;
    cancelAnimationFrame(rafId);
  };
}
