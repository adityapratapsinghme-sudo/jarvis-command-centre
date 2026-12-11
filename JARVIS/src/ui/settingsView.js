import { audio } from '../core/audio.js';
import { bus } from '../core/bus.js';
import { notifications } from '../core/notifications.js';
import { ACCENT_PRESETS, preferences } from '../core/preferences.js';
import { KEYBOARD_SHORTCUTS, createProvenanceTag } from '../core/provenance.js';

/**
 * Render the dedicated Settings & Preferences view (#/settings).
 * Preserves the exact asymmetric hairline editorial aesthetic.
 * @param {HTMLElement} container
 * @param {{ onReturn: () => void, onBack: () => void }} ctx
 * @returns {() => void}
 */
export function renderSettingsView(container, ctx) {
  const root = document.createElement('section');
  root.className = 'settings-canvas';
  root.setAttribute('aria-label', 'Interface Settings and Shortcuts');

  // Left Column: Preferences Controls
  const colControls = document.createElement('div');
  colControls.className = 'editorial-col settings-col';

  const headBlock = document.createElement('div');
  headBlock.className = 'briefing-block';
  headBlock.innerHTML = `
    <div class="briefing-eyebrow">
      <span class="eyebrow-tick"></span>
      <span class="mono-label">System Configuration // Local Vault</span>
    </div>
    <h1 class="briefing-greeting">Interface Settings</h1>
    <p class="briefing-summary">
      Adjust chronometry, visual signal accent, motion cadence, and navigation density. All changes persist automatically to browser storage.
    </p>
  `;

  const actionBar = document.createElement('div');
  actionBar.className = 'staged-actions';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'staged-return';
  backBtn.textContent = '← Back';
  backBtn.addEventListener('click', ctx.onBack);

  const homeBtn = document.createElement('button');
  homeBtn.type = 'button';
  homeBtn.className = 'staged-return';
  homeBtn.textContent = 'Return to Command';
  homeBtn.addEventListener('click', ctx.onReturn);

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'staged-return staged-return--muted';
  resetBtn.textContent = 'Reset Defaults';
  resetBtn.addEventListener('click', () => {
    preferences.reset();
    notifications.push({
      title: 'Preferences Reset',
      message: 'Interface configuration restored to factory defaults.',
      kind: 'LOCAL'
    });
  });

  actionBar.append(backBtn, homeBtn, resetBtn);

  // Settings Rows
  const prefsSection = document.createElement('div');
  prefsSection.className = 'telemetry-section';

  const prefsHeader = document.createElement('div');
  prefsHeader.className = 'section-header';
  prefsHeader.innerHTML = `<span class="mono-label">Persisted Preferences</span>`;
  prefsHeader.appendChild(createProvenanceTag('LOCAL', 'Saved in localStorage'));

  const prefsList = document.createElement('div');
  prefsList.className = 'settings-list';

  function buildOptionGroup(label, description, options, getVal, onSelect) {
    const row = document.createElement('div');
    row.className = 'setting-row';

    const info = document.createElement('div');
    info.className = 'setting-info';
    info.innerHTML = `
      <span class="setting-label">${label}</span>
      <span class="setting-desc">${description}</span>
    `;

    const seg = document.createElement('div');
    seg.className = 'setting-segmented';

    const buttons = options.map((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.textContent = opt.label;
      btn.dataset.value = String(opt.value);
      btn.addEventListener('click', () => onSelect(opt.value));
      seg.appendChild(btn);
      return btn;
    });

    function sync() {
      const cur = String(getVal());
      for (const b of buttons) {
        b.setAttribute('aria-pressed', String(b.dataset.value === cur));
      }
    }

    sync();
    row.append(info, seg);
    return { row, sync };
  }

  const clockRow = buildOptionGroup(
    'Chronometry Format',
    'Applies to header clock, Command chronometry, and logs.',
    [
      { label: '24-Hour', value: '24h' },
      { label: '12-Hour', value: '12h' }
    ],
    () => preferences.get().clockFormat,
    (val) => preferences.update({ clockFormat: val })
  );

  const accentRow = buildOptionGroup(
    'Instrument Accent',
    'Primary signal color for active indicators and waveform.',
    Object.entries(ACCENT_PRESETS).map(([k, v]) => ({ label: v.label, value: k })),
    () => preferences.get().accent,
    (val) => preferences.update({ accent: val })
  );

  const railRow = buildOptionGroup(
    'Desktop Navigation Rail',
    'Expanded subsystem labels or compact index rail.',
    [
      { label: 'Expanded', value: false },
      { label: 'Compact', value: true }
    ],
    () => preferences.get().railCollapsed,
    (val) => preferences.update({ railCollapsed: val })
  );

  const motionRow = buildOptionGroup(
    'Motion & Transitions',
    'Minimize module transitions and ambient reticle pulse.',
    [
      { label: 'Standard', value: false },
      { label: 'Reduced', value: true }
    ],
    () => preferences.get().reducedMotion,
    (val) => preferences.update({ reducedMotion: val })
  );

  const waveRow = buildOptionGroup(
    'Harmonic Carrier',
    'Continuous waveform oscillation on Command aperture.',
    [
      { label: 'Active', value: false },
      { label: 'Paused', value: true }
    ],
    () => preferences.get().waveformPaused,
    (val) => preferences.update({ waveformPaused: val })
  );

  const syncers = [clockRow.sync, accentRow.sync, railRow.sync, motionRow.sync, waveRow.sync];
  prefsList.append(clockRow.row, accentRow.row, railRow.row, motionRow.row, waveRow.row);
  prefsSection.append(prefsHeader, prefsList);

  // Audio Experience Section
  const audioSection = document.createElement('div');
  audioSection.className = 'telemetry-section';

  const audioHeader = document.createElement('div');
  audioHeader.className = 'section-header';
  audioHeader.innerHTML = `<span class="mono-label">Audio Experience</span>`;
  audioHeader.appendChild(createProvenanceTag('LOCAL', 'Web Audio API synthesis, muted by default'));

  const audioList = document.createElement('div');
  audioList.className = 'settings-list';

  const masterAudioRow = buildOptionGroup(
    'Master Sound',
    'Disabled by default. Enables subtle synthesized system cues.',
    [
      { label: 'Muted', value: false },
      { label: 'Active', value: true }
    ],
    () => preferences.get().audioEnabled,
    (val) => {
      preferences.update({ audioEnabled: val });
      if (val) audio.unlockAndEnable(true);
      else audio.stopAll();
    }
  );

  // Volume Slider + Test Chime Row
  const volRow = document.createElement('div');
  volRow.className = 'setting-row';
  volRow.innerHTML = `
    <div class="setting-info">
      <span class="setting-label">Master Volume</span>
      <span class="setting-desc">Output gain level for synthesized Web Audio cues.</span>
    </div>
    <div class="audio-volume-control">
      <input type="range" class="audio-slider" min="0" max="100" step="5" aria-label="Master Volume" />
      <span class="mono-value audio-vol-val" data-field="vol-pct">35%</span>
      <button type="button" class="drawer-action-btn" data-action="test-audio">Test</button>
    </div>
  `;
  const volSlider = volRow.querySelector('.audio-slider');
  const volLabel = volRow.querySelector('[data-field="vol-pct"]');
  const testAudioBtn = volRow.querySelector('[data-action="test-audio"]');

  function syncVolume() {
    const pct = Math.round(preferences.get().audioVolume * 100);
    if (volSlider) volSlider.value = String(pct);
    if (volLabel) volLabel.textContent = `${pct}%`;
  }
  syncVolume();

  volSlider?.addEventListener('input', (e) => {
    const pct = Number(e.target.value);
    preferences.update({ audioVolume: pct / 100 });
  });

  testAudioBtn?.addEventListener('click', () => {
    if (!preferences.get().audioEnabled) {
      preferences.update({ audioEnabled: true });
      audio.unlockAndEnable(false);
    }
    audio.playCommandConfirmation();
  });

  const ifaceAudioRow = buildOptionGroup(
    'Interface Effects',
    'Module switches, button clicks, and command confirmations.',
    [
      { label: 'Off', value: false },
      { label: 'On', value: true }
    ],
    () => preferences.get().audioInterface,
    (val) => preferences.update({ audioInterface: val })
  );

  const radarAudioRow = buildOptionGroup(
    'Radar Effects',
    'Diagnostic sweep pulses and target detection cues.',
    [
      { label: 'Off', value: false },
      { label: 'On', value: true }
    ],
    () => preferences.get().audioRadar,
    (val) => preferences.update({ audioRadar: val })
  );

  const voiceAudioRow = buildOptionGroup(
    'Voice Interface',
    'Short listening and voice recognition chimes.',
    [
      { label: 'Off', value: false },
      { label: 'On', value: true }
    ],
    () => preferences.get().audioVoice,
    (val) => preferences.update({ audioVoice: val })
  );

  const notifyAudioRow = buildOptionGroup(
    'System Alerts',
    'Digital chimes for incoming system notifications.',
    [
      { label: 'Off', value: false },
      { label: 'On', value: true }
    ],
    () => preferences.get().audioNotifications,
    (val) => preferences.update({ audioNotifications: val })
  );

  syncers.push(
    masterAudioRow.sync,
    syncVolume,
    ifaceAudioRow.sync,
    radarAudioRow.sync,
    voiceAudioRow.sync,
    notifyAudioRow.sync
  );
  audioList.append(
    masterAudioRow.row,
    volRow,
    ifaceAudioRow.row,
    radarAudioRow.row,
    voiceAudioRow.row,
    notifyAudioRow.row
  );
  audioSection.append(audioHeader, audioList);

  colControls.append(headBlock, prefsSection, audioSection, actionBar);

  // Right Column: Keyboard Shortcuts Reference
  const colDocs = document.createElement('aside');
  colDocs.className = 'editorial-col col-telemetry';
  colDocs.setAttribute('aria-label', 'Keyboard Shortcuts Reference');

  const docSec = document.createElement('div');
  docSec.className = 'telemetry-section';

  const docHeader = document.createElement('div');
  docHeader.className = 'section-header';
  docHeader.innerHTML = `<span class="mono-label">Keyboard Shortcuts</span>`;
  docHeader.appendChild(createProvenanceTag('LOCAL', 'Global command bindings'));

  const scList = document.createElement('ul');
  scList.className = 'shortcuts-list';
  for (const item of KEYBOARD_SHORTCUTS) {
    const li = document.createElement('li');
    li.className = 'shortcut-row';
    li.innerHTML = `
      <kbd class="shortcut-kbd">${item.keys}</kbd>
      <span class="shortcut-desc">${item.action}</span>
    `;
    scList.appendChild(li);
  }

  docSec.append(docHeader, scList);
  colDocs.appendChild(docSec);

  root.append(colControls, colDocs);
  container.replaceChildren(root);

  const unsub = bus.on('preferences:changed', () => {
    for (const fn of syncers) fn();
  });

  return () => {
    unsub();
  };
}
