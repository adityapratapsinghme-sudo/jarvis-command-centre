import { audio } from '../core/audio.js';
import { bus } from '../core/bus.js';
import { notifications } from '../core/notifications.js';
import { preferences } from '../core/preferences.js';
import { MODULES, createProvenanceTag } from '../core/provenance.js';
import {
  formatTime,
  getOperationalGreeting,
  readBrowserTelemetry,
  startFrameMonitor
} from '../core/telemetry.js';
import { mountSignatureInstrument } from './signature.js';

/**
 * Render the Main Command Interface (Phase 2 primary view).
 * @param {HTMLElement} container
 * @param {{ activity: import('../core/telemetry.js').ActivityTracker, onNavigate: (id: string) => void }} ctx
 * @returns {() => void} cleanup function
 */
export function renderCommandView(container, ctx) {
  const now = new Date();
  const greeting = getOperationalGreeting(now);
  const initialTel = readBrowserTelemetry();

  const root = document.createElement('section');
  root.className = 'command-canvas';
  root.setAttribute('aria-label', 'Main Command Interface');

  // =========================================================================
  // Column 1: Editorial Briefing & Quick Module Access
  // =========================================================================
  const colEditorial = document.createElement('div');
  colEditorial.className = 'editorial-col col-editorial';

  const briefingBlock = document.createElement('div');
  briefingBlock.className = 'briefing-block';

  const eyebrow = document.createElement('div');
  eyebrow.className = 'briefing-eyebrow';
  eyebrow.innerHTML = `<span class="eyebrow-tick"></span><span class="mono-label">Operational Briefing // Core 01</span>`;

  const greetingHeading = document.createElement('h1');
  greetingHeading.className = 'briefing-greeting';
  greetingHeading.textContent = greeting.salutation;

  const summaryPara = document.createElement('p');
  summaryPara.className = 'briefing-summary';
  summaryPara.textContent = greeting.summary;

  const metaStrip = document.createElement('div');
  metaStrip.className = 'briefing-meta-strip';
  metaStrip.innerHTML = `
    <div class="meta-datum">
      <span class="mono-label">Watch</span>
      <span class="meta-datum-val" data-field="watch">${greeting.watchLabel}</span>
    </div>
    <div class="meta-datum">
      <span class="mono-label">Runtime</span>
      <span class="meta-datum-val">BROWSER NATIVE</span>
    </div>
    <div class="meta-datum">
      <span class="mono-label">Status</span>
      <span class="meta-datum-val">NOMINAL</span>
    </div>
  `;

  briefingBlock.append(eyebrow, greetingHeading, summaryPara, metaStrip);

  // Quick Module Access (future modules staged)
  const quickBlock = document.createElement('div');
  quickBlock.className = 'quick-access-block';

  const quickHeader = document.createElement('div');
  quickHeader.className = 'section-header';
  quickHeader.innerHTML = `<span class="mono-label">Subsystem Directory</span>`;
  quickHeader.appendChild(createProvenanceTag('LOCAL', 'Local shell module index'));

  const quickList = document.createElement('ul');
  quickList.className = 'quick-list';

  for (const mod of MODULES.filter((m) => m.id !== 'command')) {
    const li = document.createElement('li');
    li.className = 'quick-row';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quick-row-btn';
    btn.innerHTML = `
      <span class="quick-row-code">${mod.code}</span>
      <span class="quick-row-main">
        <span class="quick-row-name">${mod.name}</span>
        <span class="quick-row-desc">${mod.descriptor}</span>
      </span>
      <span class="quick-row-state">${mod.active ? 'Ready' : 'Staged'}</span>
    `;
    btn.addEventListener('click', () => ctx.onNavigate(mod.id));
    li.appendChild(btn);
    quickList.appendChild(li);
  }

  quickBlock.append(quickHeader, quickList);
  colEditorial.append(briefingBlock, quickBlock);

  // =========================================================================
  // Column 2: Central Signature Visualisation
  // =========================================================================
  const colInstrument = document.createElement('div');
  colInstrument.className = 'editorial-col col-instrument';

  const instrumentFrame = document.createElement('div');
  instrumentFrame.className = 'instrument-frame';

  const instrumentHeader = document.createElement('div');
  instrumentHeader.className = 'instrument-header';
  instrumentHeader.innerHTML = `<span class="mono-label">Harmonic Phase Aperture</span>`;
  instrumentHeader.appendChild(
    createProvenanceTag('SIM', 'Simulated harmonic carrier modulated by client frame timing')
  );

  const stage = document.createElement('div');
  stage.className = 'instrument-stage';

  const svgHost = document.createElement('div');
  svgHost.style.width = '100%';
  svgHost.style.height = '100%';

  const calloutTL = document.createElement('div');
  calloutTL.className = 'instrument-callout instrument-callout--tl';
  calloutTL.innerHTML = `<span class="mono-label">Azimuth</span><span class="callout-val" data-field="azimuth">042.0°</span>`;

  const calloutTR = document.createElement('div');
  calloutTR.className = 'instrument-callout instrument-callout--tr';
  calloutTR.innerHTML = `<span class="mono-label">Carrier</span><span class="callout-val">0.42 Hz</span>`;

  const calloutBL = document.createElement('div');
  calloutBL.className = 'instrument-callout instrument-callout--bl';
  calloutBL.innerHTML = `<span class="mono-label">Cadence</span><span class="callout-val" data-field="cadence-mini">-- Hz</span>`;

  const calloutBR = document.createElement('div');
  calloutBR.className = 'instrument-callout instrument-callout--br';
  calloutBR.innerHTML = `<span class="mono-label">Reference</span><span class="callout-val">J2000.0</span>`;

  stage.append(svgHost, calloutTL, calloutTR, calloutBL, calloutBR);

  const instrumentFooter = document.createElement('div');
  instrumentFooter.className = 'instrument-footer';

  const metricsGroup = document.createElement('div');
  metricsGroup.className = 'instrument-metrics';
  metricsGroup.innerHTML = `
    <div class="meta-datum">
      <span class="mono-label">Mode</span>
      <span class="meta-datum-val" data-field="scan-mode">PASSIVE LOCK</span>
    </div>
    <div class="meta-datum">
      <span class="mono-label">Jitter</span>
      <span class="meta-datum-val" data-field="jitter-mini">-- ms</span>
    </div>
  `;

  const sweepBtn = document.createElement('button');
  sweepBtn.type = 'button';
  sweepBtn.className = 'sweep-trigger';
  sweepBtn.dataset.scanning = 'false';
  sweepBtn.textContent = 'Run Sweep';

  instrumentFooter.append(metricsGroup, sweepBtn);
  instrumentFrame.append(instrumentHeader, stage, instrumentFooter);
  colInstrument.appendChild(instrumentFrame);

  // =========================================================================
  // Column 3: Chronometry, System Overview, Network & Activity
  // =========================================================================
  const colTelemetry = document.createElement('aside');
  colTelemetry.className = 'editorial-col col-telemetry';
  colTelemetry.setAttribute('aria-label', 'System and Network Telemetry');

  const stack = document.createElement('div');
  stack.className = 'telemetry-stack';

  // 1. Chronometry
  const chronoSec = document.createElement('section');
  chronoSec.className = 'telemetry-section';
  const chronoHeader = document.createElement('div');
  chronoHeader.className = 'section-header';
  chronoHeader.innerHTML = `<span class="mono-label">Chronometry</span>`;
  chronoHeader.appendChild(createProvenanceTag('LIVE', 'Client system clock'));

  const chronoReadout = document.createElement('div');
  chronoReadout.className = 'chrono-readout';
  const initUse24 = preferences.get().clockFormat === '24h';
  const initTimeStr = formatTime(now, initUse24);
  chronoReadout.innerHTML = `
    <div class="chrono-main">
      <span data-field="hm">${initTimeStr.slice(0, 5)}</span><span class="chrono-seconds" data-field="sec">:${initTimeStr.slice(6)}</span>
    </div>
  `;

  const chronoSub = document.createElement('div');
  chronoSub.className = 'chrono-sub';
  chronoSub.innerHTML = `
    <span data-field="utc">UTC --:--:--</span>
    <span data-field="tz">${initialTel.timezone}</span>
  `;

  chronoSec.append(chronoHeader, chronoReadout, chronoSub);

  // 2. System Overview
  const sysSec = document.createElement('section');
  sysSec.className = 'telemetry-section';
  const sysHeader = document.createElement('div');
  sysHeader.className = 'section-header';
  sysHeader.innerHTML = `<span class="mono-label">System Overview</span>`;
  sysHeader.appendChild(createProvenanceTag('LIVE', 'Browser-exposed hardware & display metrics'));

  const sysList = document.createElement('div');
  sysList.className = 'kv-list';
  sysList.innerHTML = `
    <div class="kv-row">
      <span class="kv-key">Frame Cadence</span>
      <span class="kv-val" data-field="fps">Measuring…</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Logical Cores</span>
      <span class="kv-val" data-field="cores" data-muted="${!initialTel.coresSupported}">${initialTel.cores}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Viewport</span>
      <span class="kv-val" data-field="viewport">${initialTel.viewport}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Device Memory</span>
      <span class="kv-val" data-field="memory" data-muted="${!initialTel.memorySupported}">${initialTel.memory}</span>
    </div>
  `;
  sysSec.append(sysHeader, sysList);

  // 3. Network Status
  const netSec = document.createElement('section');
  netSec.className = 'telemetry-section';
  const netHeader = document.createElement('div');
  netHeader.className = 'section-header';
  netHeader.innerHTML = `<span class="mono-label">Network Link</span>`;
  netHeader.appendChild(
    createProvenanceTag(initialTel.linkSupported ? 'LIVE' : 'N/A', 'Navigator online & connection APIs')
  );

  const netList = document.createElement('div');
  netList.className = 'kv-list';
  netList.innerHTML = `
    <div class="kv-row">
      <span class="kv-key">Link State</span>
      <span class="kv-val" data-field="online">${initialTel.online ? 'ONLINE' : 'OFFLINE'}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Throughput</span>
      <span class="kv-val" data-field="link-quality" data-muted="${!initialTel.linkSupported}">${initialTel.linkQuality}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Latency Hint</span>
      <span class="kv-val" data-field="link-detail" data-muted="${!initialTel.linkSupported}">${initialTel.linkDetail}</span>
    </div>
  `;
  netSec.append(netHeader, netList);

  // 4. Activity Log
  const actSec = document.createElement('section');
  actSec.className = 'telemetry-section';
  const actHeader = document.createElement('div');
  actHeader.className = 'section-header';
  actHeader.innerHTML = `<span class="mono-label">Activity Stream</span>`;
  actHeader.appendChild(createProvenanceTag('LOCAL', 'Session telemetry & event buffer'));

  const actList = document.createElement('ul');
  actList.className = 'activity-list';
  actSec.append(actHeader, actList);

  stack.append(chronoSec, sysSec, netSec, actSec);
  colTelemetry.appendChild(stack);

  root.append(colEditorial, colInstrument, colTelemetry);
  container.replaceChildren(root);

  // =========================================================================
  // Live Bindings & Instrumentation Loops
  // =========================================================================
  const field = (name) => root.querySelector(`[data-field="${name}"]`);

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

  const instrument = mountSignatureInstrument(svgHost, {
    onAzimuthChange(deg) {
      const el = field('azimuth');
      if (el) el.textContent = `${deg.toFixed(1).padStart(5, '0')}°`;
    },
    onSweepComplete() {
      sweepBtn.dataset.scanning = 'false';
      sweepBtn.textContent = 'Run Sweep';
      const modeEl = field('scan-mode');
      if (modeEl) modeEl.textContent = preferences.get().waveformPaused ? 'CARRIER PAUSED' : 'PASSIVE LOCK';
      ctx.activity.record('Harmonic sweep completed', 'SIM');
      audio.playCommandConfirmation();
      notifications.push({
        title: 'Diagnostic Sweep Complete',
        message: 'Harmonic phase aperture returned nominal carrier lock.',
        kind: 'SIM'
      });
    }
  });

  function startSweep() {
    if (sweepBtn.dataset.scanning === 'true') return;
    sweepBtn.dataset.scanning = 'true';
    sweepBtn.textContent = 'Scanning…';
    const modeEl = field('scan-mode');
    if (modeEl) modeEl.textContent = 'ACTIVE SWEEP';
    ctx.activity.record('Diagnostic harmonic sweep initiated', 'SIM');
    audio.playRadarSweep();
    instrument.triggerSweep();
  }

  sweepBtn.addEventListener('click', startSweep);

  // Clock updater
  function updateClock() {
    const d = new Date();
    const use24 = preferences.get().clockFormat === '24h';
    const localStr = formatTime(d, use24);
    const hmEl = field('hm');
    const secEl = field('sec');
    const utcEl = field('utc');

    if (hmEl) hmEl.textContent = localStr.slice(0, 5);
    if (secEl) secEl.textContent = `:${localStr.slice(6)}`;
    if (utcEl) {
      const uh = String(d.getUTCHours()).padStart(2, '0');
      const um = String(d.getUTCMinutes()).padStart(2, '0');
      const us = String(d.getUTCSeconds()).padStart(2, '0');
      utcEl.textContent = `UTC ${uh}:${um}:${us}`;
    }

    const updatedGreeting = getOperationalGreeting(d);
    if (greetingHeading.textContent !== updatedGreeting.salutation) {
      greetingHeading.textContent = updatedGreeting.salutation;
      summaryPara.textContent = updatedGreeting.summary;
      const watchEl = field('watch');
      if (watchEl) watchEl.textContent = updatedGreeting.watchLabel;
    }
  }

  updateClock();
  const clockTimer = setInterval(updateClock, 1000);

  // Frame cadence monitor
  const stopFrames = startFrameMonitor(({ fps, jitterMs }) => {
    const fpsEl = field('fps');
    const miniCadence = field('cadence-mini');
    const miniJitter = field('jitter-mini');
    if (fpsEl) fpsEl.textContent = `${fps} Hz`;
    if (miniCadence) miniCadence.textContent = `${fps} Hz`;
    if (miniJitter) miniJitter.textContent = `${jitterMs} ms`;
  });

  // Network & resize listeners
  function syncNetwork() {
    const tel = readBrowserTelemetry();
    const onlineEl = field('online');
    const qualEl = field('link-quality');
    const detEl = field('link-detail');
    if (onlineEl) onlineEl.textContent = tel.online ? 'ONLINE' : 'OFFLINE';
    if (qualEl) {
      qualEl.textContent = tel.linkQuality;
      qualEl.dataset.muted = String(!tel.linkSupported);
    }
    if (detEl) {
      detEl.textContent = tel.linkDetail;
      detEl.dataset.muted = String(!tel.linkSupported);
    }
  }

  function handleOnline() {
    syncNetwork();
    ctx.activity.record('Network link restored', 'LIVE');
    notifications.push({
      title: 'Network Link Restored',
      message: 'Browser reports active network connectivity.',
      kind: 'LIVE'
    });
  }

  function handleOffline() {
    syncNetwork();
    ctx.activity.record('Network link disconnected', 'LIVE');
    notifications.push({
      title: 'Network Link Offline',
      message: 'Browser reports loss of network connectivity.',
      kind: 'LIVE'
    });
  }

  function handleResize() {
    const tel = readBrowserTelemetry();
    const vpEl = field('viewport');
    if (vpEl) vpEl.textContent = tel.viewport;
  }

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  window.addEventListener('resize', handleResize);
  const unsubActivity = bus.on('activity:updated', ({ entries }) => renderActivity(entries));
  const unsubSweep = bus.on('command:sweep', startSweep);
  const unsubPrefs = bus.on('preferences:changed', ({ preferences: prefs }) => {
    updateClock();
    const modeEl = field('scan-mode');
    if (modeEl && sweepBtn.dataset.scanning !== 'true') {
      modeEl.textContent = prefs.waveformPaused ? 'CARRIER PAUSED' : 'PASSIVE LOCK';
    }
  });

  return () => {
    clearInterval(clockTimer);
    stopFrames();
    instrument.destroy();
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    window.removeEventListener('resize', handleResize);
    unsubActivity();
    unsubSweep();
    unsubPrefs();
  };
}

/**
 * Render a restrained staged-module placeholder when navigating to future modules.
 * @param {HTMLElement} container
 * @param {typeof MODULES[number]} mod
 * @param {{ onReturn: () => void, onBack: () => void }} ctx
 * @returns {() => void}
 */
export function renderStagedView(container, mod, ctx) {
  const wrap = document.createElement('section');
  wrap.className = 'staged-view';
  wrap.setAttribute('aria-label', `${mod.name} Subsystem Staged`);

  const panel = document.createElement('div');
  panel.className = 'staged-panel';
  panel.innerHTML = `
    <div class="briefing-eyebrow">
      <span class="eyebrow-tick"></span>
      <span class="mono-label">Subsystem ${mod.code} // Staged Module</span>
    </div>
    <h1 class="staged-title">${mod.name}</h1>
    <p class="staged-copy">
      ${mod.descriptor}. This subsystem is wired into the navigation shell and keyboard router (Key ${Number(mod.code)}), and is ready for its dedicated implementation phase.
    </p>
    <div class="briefing-meta-strip">
      <div class="meta-datum">
        <span class="mono-label">Module Code</span>
        <span class="meta-datum-val">${mod.code}</span>
      </div>
      <div class="meta-datum">
        <span class="mono-label">Shortcut</span>
        <span class="meta-datum-val">KEY ${Number(mod.code)}</span>
      </div>
      <div class="meta-datum">
        <span class="mono-label">State</span>
        <span class="meta-datum-val">STAGED</span>
      </div>
    </div>
  `;

  const actions = document.createElement('div');
  actions.className = 'staged-actions';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'staged-return';
  backBtn.textContent = '← Back';
  backBtn.addEventListener('click', ctx.onBack);

  const returnBtn = document.createElement('button');
  returnBtn.type = 'button';
  returnBtn.className = 'staged-return';
  returnBtn.textContent = 'Return to Command';
  returnBtn.addEventListener('click', ctx.onReturn);

  actions.append(backBtn, returnBtn);
  panel.appendChild(actions);
  wrap.appendChild(panel);
  container.replaceChildren(wrap);

  return () => {};
}
