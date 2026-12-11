import { audio } from '../core/audio.js';
import { bus } from '../core/bus.js';
import { createProvenanceTag } from '../core/provenance.js';
import {
  formatDuration,
  observeLongTasks,
  probeBattery,
  probeSystemSnapshot
} from '../core/systemsProbe.js';
import { startFrameMonitor } from '../core/telemetry.js';

const HISTORY_LIMIT = 60;

/**
 * Draw a crisp, DPR-scaled hairline sparkline on a 2D canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {number[]} samples
 */
function drawCadenceChart(canvas, samples) {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(200, Math.floor(rect.width));
  const height = Math.max(64, Math.floor(rect.height));
  const dpr = window.devicePixelRatio || 1;

  if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const accent =
    getComputedStyle(document.documentElement).getPropertyValue('--accent-cyan').trim() || '#66c7e2';

  // Subtle horizontal reference lines (30 Hz, 60 Hz)
  ctx.strokeStyle = 'rgba(168, 198, 228, 0.08)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 4]);
  for (const ratio of [0.25, 0.5, 0.75]) {
    const y = Math.round(height * ratio) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  if (samples.length < 2) return;

  const maxVal = Math.max(65, ...samples);
  const padTop = 8;
  const padBottom = 6;
  const usableH = height - padTop - padBottom;

  const points = samples.map((val, idx) => {
    const x = (idx / (HISTORY_LIMIT - 1)) * width + (HISTORY_LIMIT - samples.length) * (width / (HISTORY_LIMIT - 1));
    const clamped = Math.max(0, Math.min(val, maxVal));
    const y = padTop + usableH * (1 - clamped / maxVal);
    return { x, y };
  });

  // Translucent area under trace
  const grad = ctx.createLinearGradient(0, padTop, 0, height);
  grad.addColorStop(0, 'rgba(102, 199, 226, 0.14)');
  grad.addColorStop(1, 'rgba(102, 199, 226, 0.0)');

  ctx.beginPath();
  ctx.moveTo(points[0].x, height);
  for (const pt of points) ctx.lineTo(pt.x, pt.y);
  ctx.lineTo(points[points.length - 1].x, height);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Primary hairline trace
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Latest sample point marker
  const last = points[points.length - 1];
  ctx.beginPath();
  ctx.arc(last.x, last.y, 2.5, 0, Math.PI * 2);
  ctx.fillStyle = '#edf3f9';
  ctx.fill();
}

/**
 * Render the 02 SYSTEMS diagnostics interface.
 * @param {HTMLElement} container
 * @param {{
 *   activity: import('../core/telemetry.js').ActivityTracker,
 *   sessionStartMs: number,
 *   onReturn: () => void,
 *   onBack: () => void
 * }} ctx
 * @returns {() => void}
 */
export function renderSystemsView(container, ctx) {
  const snap = probeSystemSnapshot();

  const root = document.createElement('section');
  root.className = 'systems-canvas';
  root.setAttribute('aria-label', 'Systems Diagnostics');

  // =========================================================================
  // Left Column: Header, Performance & Charts, Browser Environment
  // =========================================================================
  const colMain = document.createElement('div');
  colMain.className = 'editorial-col systems-main';

  const headerBlock = document.createElement('div');
  headerBlock.className = 'briefing-block';
  headerBlock.innerHTML = `
    <div class="briefing-eyebrow">
      <span class="eyebrow-tick"></span>
      <span class="mono-label">Subsystem 02 // Browser Diagnostics</span>
    </div>
    <h1 class="briefing-greeting">Systems Monitor</h1>
    <p class="briefing-summary">
      Live telemetry exposed by browser-native APIs. Restricted hardware sensors are reported honestly without fabrication.
    </p>
  `;

  const actionRow = document.createElement('div');
  actionRow.className = 'staged-actions';

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'sweep-trigger';
  refreshBtn.textContent = 'Refresh Probe';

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

  actionRow.append(refreshBtn, backBtn, cmdBtn);
  headerBlock.appendChild(actionRow);

  // Performance & Cadence Section
  const perfSec = document.createElement('section');
  perfSec.className = 'telemetry-section';

  const perfHeader = document.createElement('div');
  perfHeader.className = 'section-header';
  perfHeader.innerHTML = `<span class="mono-label">Performance &amp; Cadence</span>`;
  perfHeader.appendChild(createProvenanceTag('LIVE', 'Real-time requestAnimationFrame & Performance APIs'));

  const perfMetricsStrip = document.createElement('div');
  perfMetricsStrip.className = 'systems-metric-strip';
  perfMetricsStrip.innerHTML = `
    <div class="meta-datum">
      <span class="mono-label">Cadence</span>
      <span class="meta-datum-val" data-field="sys-fps">Measuring…</span>
    </div>
    <div class="meta-datum">
      <span class="mono-label">Jitter</span>
      <span class="meta-datum-val" data-field="sys-jitter">-- ms</span>
    </div>
    <div class="meta-datum">
      <span class="mono-label">App Uptime</span>
      <span class="meta-datum-val" data-field="sys-uptime">${formatDuration(performance.now())}</span>
    </div>
    <div class="meta-datum">
      <span class="mono-label">Long Tasks</span>
      <span class="meta-datum-val" data-field="sys-longtasks">Checking…</span>
    </div>
  `;

  const chartWrap = document.createElement('div');
  chartWrap.className = 'systems-chart-wrap';
  chartWrap.innerHTML = `
    <div class="chart-caption">
      <span class="mono-label">Frame Cadence History (60s)</span>
      <span class="mono-value chart-stats" data-field="chart-stats">AVG -- Hz · MIN -- Hz</span>
    </div>
  `;
  const chartCanvas = document.createElement('canvas');
  chartCanvas.className = 'systems-chart-canvas';
  chartCanvas.setAttribute('aria-label', 'Live frame cadence sparkline');
  chartWrap.appendChild(chartCanvas);

  const memList = document.createElement('div');
  memList.className = 'kv-list';
  memList.innerHTML = `
    <div class="kv-row">
      <span class="kv-key">DOM Content Loaded</span>
      <span class="kv-val" data-field="dom-ready" data-muted="${snap.domReadyMs === null}">${
        snap.domReadyMs !== null ? `${snap.domReadyMs} ms` : 'Unavailable'
      }</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">JS Heap Allocated</span>
      <span class="kv-val" data-field="heap-used" data-muted="${!snap.memoryInfo.supported}">${
        snap.memoryInfo.supported ? `${snap.memoryInfo.usedMB} / ${snap.memoryInfo.totalMB} MB` : 'Restricted'
      }</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">JS Heap Limit</span>
      <span class="kv-val" data-field="heap-limit" data-muted="${!snap.memoryInfo.supported}">${
        snap.memoryInfo.supported ? `${snap.memoryInfo.limitMB} MB` : 'Non-Chromium / Restricted'
      }</span>
    </div>
  `;

  perfSec.append(perfHeader, perfMetricsStrip, chartWrap, memList);

  // Browser & Display Environment Section
  const envSec = document.createElement('section');
  envSec.className = 'telemetry-section';

  const envHeader = document.createElement('div');
  envHeader.className = 'section-header';
  envHeader.innerHTML = `<span class="mono-label">Browser &amp; Display Environment</span>`;
  envHeader.appendChild(createProvenanceTag('LIVE', 'Navigator & Screen APIs'));

  const envList = document.createElement('div');
  envList.className = 'kv-list';
  envList.innerHTML = `
    <div class="kv-row">
      <span class="kv-key">Browser</span>
      <span class="kv-val" data-field="browser-name">${snap.env.name}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Version</span>
      <span class="kv-val" data-field="browser-ver">${snap.env.version}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Platform</span>
      <span class="kv-val" data-field="platform">${snap.env.platform}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Logical Cores</span>
      <span class="kv-val" data-field="cores" data-muted="${!snap.coresSupported}">${snap.cores}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Device Memory Hint</span>
      <span class="kv-val" data-field="dev-mem" data-muted="${!snap.deviceMemorySupported}">${snap.deviceMemory}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Screen Resolution</span>
      <span class="kv-val" data-field="screen-res">${snap.screenRes} (${snap.colorDepth})</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Viewport</span>
      <span class="kv-val" data-field="viewport">${snap.viewport}</span>
    </div>
  `;

  envSec.append(envHeader, envList);
  colMain.append(headerBlock, perfSec, envSec);

  // =========================================================================
  // Right Column: Battery, Network & System Activity
  // =========================================================================
  const colSide = document.createElement('aside');
  colSide.className = 'editorial-col col-telemetry';
  colSide.setAttribute('aria-label', 'Power, Network and Session Activity');

  const stack = document.createElement('div');
  stack.className = 'telemetry-stack';

  // 1. Power & Battery
  const batSec = document.createElement('section');
  batSec.className = 'telemetry-section';
  const batHeader = document.createElement('div');
  batHeader.className = 'section-header';
  batHeader.innerHTML = `<span class="mono-label">Power &amp; Battery</span>`;
  const batTag = createProvenanceTag('N/A', 'Navigator Battery Status API');
  batHeader.appendChild(batTag);

  const batList = document.createElement('div');
  batList.className = 'kv-list';
  batList.innerHTML = `
    <div class="kv-row">
      <span class="kv-key">Charge Level</span>
      <span class="kv-val" data-field="bat-level" data-muted="true">Probing…</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Power State</span>
      <span class="kv-val" data-field="bat-state" data-muted="true">Probing…</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Time Estimate</span>
      <span class="kv-val" data-field="bat-rem" data-muted="true">Probing…</span>
    </div>
  `;
  batSec.append(batHeader, batList);

  // 2. Network Interface
  const netSec = document.createElement('section');
  netSec.className = 'telemetry-section';
  const netHeader = document.createElement('div');
  netHeader.className = 'section-header';
  netHeader.innerHTML = `<span class="mono-label">Network Interface</span>`;
  netHeader.appendChild(createProvenanceTag(snap.network.supported ? 'LIVE' : 'N/A', 'Network Information API'));

  const netList = document.createElement('div');
  netList.className = 'kv-list';
  netList.innerHTML = `
    <div class="kv-row">
      <span class="kv-key">Connectivity</span>
      <span class="kv-val" data-field="net-online">${snap.network.online ? 'ONLINE' : 'OFFLINE'}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Connection Type</span>
      <span class="kv-val" data-field="net-type" data-muted="${snap.network.type === 'Restricted'}">${snap.network.type}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Effective Type</span>
      <span class="kv-val" data-field="net-eff" data-muted="${!snap.network.supported}">${snap.network.effectiveType}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Downlink Estimate</span>
      <span class="kv-val" data-field="net-down" data-muted="${!snap.network.supported}">${snap.network.downlink}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Round-Trip Hint</span>
      <span class="kv-val" data-field="net-rtt" data-muted="${!snap.network.supported}">${snap.network.rtt}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Data Saver</span>
      <span class="kv-val" data-field="net-save" data-muted="${!snap.network.supported}">${snap.network.saveData}</span>
    </div>
  `;
  netSec.append(netHeader, netList);

  // 3. System Activity
  const actSec = document.createElement('section');
  actSec.className = 'telemetry-section';
  const actHeader = document.createElement('div');
  actHeader.className = 'section-header';
  actHeader.innerHTML = `<span class="mono-label">System Activity</span>`;
  actHeader.appendChild(createProvenanceTag('LOCAL', 'Session activity & event log'));

  const actMeta = document.createElement('div');
  actMeta.className = 'kv-list';
  actMeta.innerHTML = `
    <div class="kv-row">
      <span class="kv-key">Active Module</span>
      <span class="kv-val">02 SYSTEMS</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Session Duration</span>
      <span class="kv-val" data-field="session-dur">${formatDuration(Date.now() - ctx.sessionStartMs)}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Last Probe</span>
      <span class="kv-val" data-field="last-probe">${snap.probedAt}</span>
    </div>
  `;

  const actList = document.createElement('ul');
  actList.className = 'activity-list';
  actSec.append(actHeader, actMeta, actList);

  stack.append(batSec, netSec, actSec);
  colSide.appendChild(stack);

  root.append(colMain, colSide);
  container.replaceChildren(root);

  // =========================================================================
  // Live Bindings, Listeners & Probe Refresh
  // =========================================================================
  const field = (name) => root.querySelector(`[data-field="${name}"]`);
  const fpsHistory = [];

  function renderActivity(entries) {
    actList.replaceChildren(
      ...entries.map((item) => {
        const li = document.createElement('li');
        li.className = 'activity-item';
        const timeSpan = document.createElement('span');
        timeSpan.className = 'activity-time';
        timeSpan.textContent = item.time;

        const msgSpan = document.createElement('span');
        msgSpan.className = 'activity-msg';
        msgSpan.textContent = item.message;

        li.append(timeSpan, msgSpan, createProvenanceTag(item.kind));
        return li;
      })
    );
  }
  renderActivity(ctx.activity.entries);

  let batteryManager = null;
  function applyBattery(bat) {
    batTag.dataset.kind = bat.supported ? 'LIVE' : 'N/A';
    batTag.textContent = bat.supported ? 'LIVE' : 'N/A';

    const lvl = field('bat-level');
    const st = field('bat-state');
    const rem = field('bat-rem');
    if (lvl) {
      lvl.textContent = bat.level;
      lvl.dataset.muted = String(!bat.supported);
    }
    if (st) {
      st.textContent = bat.state;
      st.dataset.muted = String(!bat.supported);
    }
    if (rem) {
      rem.textContent = bat.remaining;
      rem.dataset.muted = String(!bat.supported);
    }
  }

  async function refreshBattery() {
    const bat = await probeBattery();
    if (bat.manager && bat.manager !== batteryManager) {
      batteryManager = bat.manager;
      batteryManager.addEventListener('levelchange', refreshBattery);
      batteryManager.addEventListener('chargingchange', refreshBattery);
    }
    applyBattery(bat);
  }
  refreshBattery();

  function refreshSnapshot() {
    const s = probeSystemSnapshot();
    const vpEl = field('viewport');
    const scrEl = field('screen-res');
    const domEl = field('dom-ready');
    const heapUsed = field('heap-used');
    const heapLimit = field('heap-limit');
    const probeEl = field('last-probe');
    const netOn = field('net-online');
    const netType = field('net-type');
    const netEff = field('net-eff');
    const netDown = field('net-down');
    const netRtt = field('net-rtt');
    const netSave = field('net-save');

    if (vpEl) vpEl.textContent = s.viewport;
    if (scrEl) scrEl.textContent = `${s.screenRes} (${s.colorDepth})`;
    if (domEl && s.domReadyMs !== null) {
      domEl.textContent = `${s.domReadyMs} ms`;
      domEl.dataset.muted = 'false';
    }
    if (heapUsed && s.memoryInfo.supported) {
      heapUsed.textContent = `${s.memoryInfo.usedMB} / ${s.memoryInfo.totalMB} MB`;
    }
    if (heapLimit && s.memoryInfo.supported) {
      heapLimit.textContent = `${s.memoryInfo.limitMB} MB`;
    }
    if (probeEl) probeEl.textContent = s.probedAt;
    if (netOn) netOn.textContent = s.network.online ? 'ONLINE' : 'OFFLINE';
    if (netType) {
      netType.textContent = s.network.type;
      netType.dataset.muted = String(s.network.type === 'Restricted');
    }
    if (netEff) netEff.textContent = s.network.effectiveType;
    if (netDown) netDown.textContent = s.network.downlink;
    if (netRtt) netRtt.textContent = s.network.rtt;
    if (netSave) netSave.textContent = s.network.saveData;
  }

  refreshBtn.addEventListener('click', () => {
    refreshSnapshot();
    refreshBattery();
    audio.playCommandConfirmation();
    ctx.activity.record('System telemetry probe refreshed', 'LIVE');
  });

  // Live Uptime & Session Clock
  const uptimeTimer = setInterval(() => {
    const upEl = field('sys-uptime');
    const sesEl = field('session-dur');
    if (upEl) upEl.textContent = formatDuration(performance.now());
    if (sesEl) sesEl.textContent = formatDuration(Date.now() - ctx.sessionStartMs);
  }, 1000);

  // Frame Cadence & Sparkline
  const stopFrames = startFrameMonitor(({ fps, jitterMs }) => {
    const fpsEl = field('sys-fps');
    const jitEl = field('sys-jitter');
    const statsEl = field('chart-stats');

    if (fpsEl) fpsEl.textContent = `${fps} Hz`;
    if (jitEl) jitEl.textContent = `${jitterMs} ms`;

    fpsHistory.push(fps);
    if (fpsHistory.length > HISTORY_LIMIT) fpsHistory.shift();

    const avg = Math.round(fpsHistory.reduce((a, b) => a + b, 0) / fpsHistory.length);
    const min = Math.min(...fpsHistory);
    if (statsEl) statsEl.textContent = `AVG ${avg} Hz · MIN ${min} Hz`;

    drawCadenceChart(chartCanvas, fpsHistory);
  });

  // Long tasks observer
  const stopLongTasks = observeLongTasks(({ supported, count, maxMs }) => {
    const el = field('sys-longtasks');
    if (!el) return;
    el.textContent = supported ? `${count} (${maxMs} ms max)` : 'Unsupported';
  });

  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  window.addEventListener('online', refreshSnapshot);
  window.addEventListener('offline', refreshSnapshot);
  window.addEventListener('resize', refreshSnapshot);
  window.addEventListener('load', refreshSnapshot, { once: true });
  if (conn && typeof conn.addEventListener === 'function') {
    conn.addEventListener('change', refreshSnapshot);
  }
  const unsubActivity = bus.on('activity:updated', ({ entries }) => renderActivity(entries));

  return () => {
    clearInterval(uptimeTimer);
    stopFrames();
    stopLongTasks();
    window.removeEventListener('online', refreshSnapshot);
    window.removeEventListener('offline', refreshSnapshot);
    window.removeEventListener('resize', refreshSnapshot);
    if (conn && typeof conn.removeEventListener === 'function') {
      conn.removeEventListener('change', refreshSnapshot);
    }
    if (batteryManager) {
      batteryManager.removeEventListener('levelchange', refreshBattery);
      batteryManager.removeEventListener('chargingchange', refreshBattery);
    }
    unsubActivity();
  };
}
