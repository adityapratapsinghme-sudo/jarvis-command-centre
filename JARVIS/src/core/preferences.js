import { bus } from './bus.js';

const STORAGE_KEY = 'jarvis.preferences.v1';

export const ACCENT_PRESETS = {
  cyan: {
    label: 'Ice Cyan',
    hex: '#66c7e2',
    dim: 'rgba(102, 199, 226, 0.34)',
    faint: 'rgba(102, 199, 226, 0.08)',
    activeRule: 'rgba(102, 199, 226, 0.50)'
  },
  blue: {
    label: 'Observatory Blue',
    hex: '#7aa7d9',
    dim: 'rgba(122, 167, 217, 0.36)',
    faint: 'rgba(122, 167, 217, 0.09)',
    activeRule: 'rgba(122, 167, 217, 0.52)'
  },
  amber: {
    label: 'Amber Watch',
    hex: '#d4a65a',
    dim: 'rgba(212, 166, 90, 0.36)',
    faint: 'rgba(212, 166, 90, 0.09)',
    activeRule: 'rgba(212, 166, 90, 0.52)'
  }
};

/**
 * @typedef {Object} UserPreferences
 * @property {'24h' | '12h'} clockFormat
 * @property {'cyan' | 'blue' | 'amber'} accent
 * @property {boolean} railCollapsed
 * @property {boolean} reducedMotion
 * @property {boolean} waveformPaused
 * @property {boolean} audioEnabled
 * @property {number} audioVolume
 * @property {boolean} audioInterface
 * @property {boolean} audioRadar
 * @property {boolean} audioVoice
 * @property {boolean} audioNotifications
 */

/** @type {UserPreferences} */
export const DEFAULT_PREFERENCES = {
  clockFormat: '24h',
  accent: 'cyan',
  railCollapsed: false,
  reducedMotion: false,
  waveformPaused: false,
  audioEnabled: false,
  audioVolume: 0.35,
  audioInterface: true,
  audioRadar: true,
  audioVoice: true,
  audioNotifications: true
};

/**
 * Load persisted preferences safely from localStorage.
 * @returns {UserPreferences}
 */
export function loadPreferences() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw);
    const vol = Number(parsed.audioVolume);
    return {
      clockFormat: parsed.clockFormat === '12h' ? '12h' : '24h',
      accent: parsed.accent in ACCENT_PRESETS ? parsed.accent : 'cyan',
      railCollapsed: Boolean(parsed.railCollapsed),
      reducedMotion: Boolean(parsed.reducedMotion),
      waveformPaused: Boolean(parsed.waveformPaused),
      audioEnabled: Boolean(parsed.audioEnabled),
      audioVolume: Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : 0.35,
      audioInterface: parsed.audioInterface !== false,
      audioRadar: parsed.audioRadar !== false,
      audioVoice: parsed.audioVoice !== false,
      audioNotifications: parsed.audioNotifications !== false
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

/**
 * Apply preferences to document root CSS variables and attributes.
 * @param {UserPreferences} prefs
 */
export function applyPreferences(prefs) {
  const root = document.documentElement;
  const preset = ACCENT_PRESETS[prefs.accent] || ACCENT_PRESETS.cyan;

  root.style.setProperty('--accent-cyan', preset.hex);
  root.style.setProperty('--accent-cyan-dim', preset.dim);
  root.style.setProperty('--accent-cyan-faint', preset.faint);
  root.style.setProperty('--rule-active', preset.activeRule);

  root.dataset.reducedMotion = String(prefs.reducedMotion);
  root.dataset.waveformPaused = String(prefs.waveformPaused);
}

/**
 * Reactive preferences store backed by localStorage.
 */
class PreferencesStore {
  constructor() {
    this.state = loadPreferences();
    applyPreferences(this.state);
  }

  /** @returns {UserPreferences} */
  get() {
    return this.state;
  }

  /**
   * Update one or more preference keys, persist, apply, and broadcast.
   * @param {Partial<UserPreferences>} patch
   */
  update(patch) {
    this.state = { ...this.state, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota/storage errors in restricted contexts
    }
    applyPreferences(this.state);
    bus.emit('preferences:changed', { preferences: this.state, patch });
  }

  reset() {
    this.update({ ...DEFAULT_PREFERENCES });
  }
}

export const preferences = new PreferencesStore();
