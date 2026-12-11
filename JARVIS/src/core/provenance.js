/**
 * Module registry and data provenance definitions.
 * Keeps real browser telemetry visually distinct from simulated or local data.
 */

/** @typedef {'LIVE' | 'SIM' | 'LOCAL' | 'N/A'} ProvenanceKind */

export const MODULES = [
  {
    id: 'command',
    code: '01',
    name: 'COMMAND',
    descriptor: 'Tactical overview & primary instrumentation',
    active: true
  },
  {
    id: 'systems',
    code: '02',
    name: 'SYSTEMS',
    descriptor: 'Hardware & cadence',
    active: true
  },
  {
    id: 'orbit',
    code: '03',
    name: 'ORBIT',
    descriptor: 'Heliocentric solar orrery',
    active: true
  },
  {
    id: 'earth',
    code: '04',
    name: 'EARTH',
    descriptor: 'Terminator & coordinates',
    active: true
  },
  {
    id: 'radar',
    code: '05',
    name: 'RADAR',
    descriptor: 'Radial sweep simulation',
    active: true
  },
  {
    id: 'terminal',
    code: '06',
    name: 'TERMINAL',
    descriptor: 'Command interpreter',
    active: true
  },
  {
    id: 'data-core',
    code: '07',
    name: 'DATA CORE',
    descriptor: 'Notes, logs & config',
    active: true
  }
];

export const KEYBOARD_SHORTCUTS = [
  { keys: '1 – 7', action: 'Switch between subsystems 01–07' },
  { keys: '[', action: 'Collapse or expand navigation rail' },
  { keys: 'N', action: 'Toggle Notification Centre' },
  { keys: 'V', action: 'Open Voice Command interface' },
  { keys: 'M', action: 'Mute or enable system audio' },
  { keys: 'S', action: 'Open Interface Settings' },
  { keys: 'Space', action: 'Run diagnostic sweep (on Command)' },
  { keys: '?', action: 'Toggle Keyboard Shortcuts reference' },
  { keys: 'Esc', action: 'Close overlay or return to Command' }
];

/**
 * Create a standardized provenance badge element.
 * @param {ProvenanceKind} kind
 * @param {string} [title]
 * @returns {HTMLSpanElement}
 */
export function createProvenanceTag(kind, title = '') {
  const tag = document.createElement('span');
  tag.className = 'provenance-tag';
  tag.dataset.kind = kind;
  tag.textContent = kind;
  if (title) tag.title = title;
  return tag;
}
