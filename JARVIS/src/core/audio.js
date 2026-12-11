import { bus } from './bus.js';
import { preferences } from './preferences.js';

/**
 * Central Web Audio API synthesizer for J.A.R.V.I.S.
 * Muted by default until explicitly enabled by the user.
 * Uses soft envelopes, low-pass/band-pass filtering, and strict voice/cooldown caps.
 */

const MAX_ACTIVE_VOICES = 4;

class JarvisAudioManager {
  constructor() {
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {GainNode | null} */
    this.masterGain = null;
    /** @type {Set<AudioNode>} */
    this.activeSources = new Set();
    /** @type {Map<string, number>} */
    this.lastPlayed = new Map();
    this.unlocked = false;

    // Unlock AudioContext on first user gesture when audio is enabled
    const unlock = () => {
      this.unlocked = true;
      if (preferences.get().audioEnabled) {
        this._ensureContext();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    // React immediately to preference changes (mute/volume)
    bus.on('preferences:changed', ({ preferences: prefs }) => {
      if (!prefs.audioEnabled) {
        this.stopAll();
      } else if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(prefs.audioVolume, this.ctx.currentTime, 0.015);
      }
    });
  }

  /** @returns {AudioContext | null} */
  _ensureContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = preferences.get().audioEnabled ? preferences.get().audioVolume : 0;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended' && this.unlocked) {
      this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  /**
   * Check whether a sound in `category` is permitted to play right now.
   * @param {'interface' | 'radar' | 'voice' | 'notifications'} category
   * @param {string} eventKey
   * @param {number} [cooldownMs]
   * @returns {boolean}
   */
  _canPlay(category, eventKey, cooldownMs = 70) {
    const prefs = preferences.get();
    if (!prefs.audioEnabled || prefs.audioVolume <= 0) return false;

    if (category === 'interface' && !prefs.audioInterface) return false;
    if (category === 'radar' && !prefs.audioRadar) return false;
    if (category === 'voice' && !prefs.audioVoice) return false;
    if (category === 'notifications' && !prefs.audioNotifications) return false;

    const now = performance.now();
    const prev = this.lastPlayed.get(eventKey) || 0;
    if (now - prev < cooldownMs) return false;
    if (this.activeSources.size >= MAX_ACTIVE_VOICES) return false;

    const ctx = this._ensureContext();
    if (!ctx || ctx.state !== 'running') return false;

    this.lastPlayed.set(eventKey, now);
    return true;
  }

  /**
   * Schedule a clean, soft-enveloped oscillator tone.
   * @param {{
   *   type?: OscillatorType,
   *   freqStart: number,
   *   freqEnd?: number,
   *   delay?: number,
   *   duration: number,
   *   gain?: number,
   *   filterFreq?: number
   * }} opts
   */
  _tone(opts) {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + (opts.delay || 0);
    const stop = start + opts.duration;
    const peakGain = opts.gain ?? 0.14;

    const osc = ctx.createOscillator();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freqStart, start);
    if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), stop);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peakGain, start + Math.min(0.015, opts.duration * 0.22));
    env.gain.exponentialRampToValueAtTime(0.0001, stop);

    if (opts.filterFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, start);
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(this.masterGain);
    this.activeSources.add(osc);
    osc.onended = () => {
      this.activeSources.delete(osc);
      osc.disconnect();
      env.disconnect();
    };

    osc.start(start);
    osc.stop(stop + 0.01);
  }

  /** Immediately silence and stop all active audio nodes. */
  stopAll() {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
    }
    for (const node of this.activeSources) {
      try {
        if (typeof node.stop === 'function') node.stop();
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources.clear();
  }

  /** Enable audio on user gesture and optionally play startup cue. */
  unlockAndEnable(playCue = true) {
    this.unlocked = true;
    const ctx = this._ensureContext();
    if (ctx && this.masterGain) {
      this.masterGain.gain.setValueAtTime(preferences.get().audioVolume, ctx.currentTime);
    }
    if (playCue) {
      // Allow immediate playback after explicit enable click
      setTimeout(() => this.playStartup(), 20);
    }
  }

  // =========================================================================
  // 1. Lifecycle & Interface Events
  // =========================================================================

  playStartup() {
    if (!this._canPlay('interface', 'startup', 400)) return;
    this._tone({ type: 'sine', freqStart: 110, freqEnd: 220, duration: 0.26, gain: 0.16 });
    this._tone({ type: 'triangle', freqStart: 330, freqEnd: 440, delay: 0.09, duration: 0.22, gain: 0.08, filterFreq: 1200 });
  }

  playSystemInit() {
    if (!this._canPlay('interface', 'sysinit', 250)) return;
    this._tone({ type: 'sine', freqStart: 440, duration: 0.07, gain: 0.1 });
    this._tone({ type: 'sine', freqStart: 660, delay: 0.075, duration: 0.11, gain: 0.12 });
  }

  playModuleActivation() {
    if (!this._canPlay('interface', 'mod-act', 90)) return;
    this._tone({ type: 'sine', freqStart: 340, freqEnd: 510, duration: 0.11, gain: 0.09 });
  }

  playModuleDeactivation() {
    if (!this._canPlay('interface', 'mod-deact', 90)) return;
    this._tone({ type: 'sine', freqStart: 420, freqEnd: 290, duration: 0.09, gain: 0.07 });
  }

  playButtonClick() {
    if (!this._canPlay('interface', 'click', 45)) return;
    this._tone({ type: 'triangle', freqStart: 920, freqEnd: 620, duration: 0.025, gain: 0.06, filterFreq: 1800 });
  }

  playCommandExecution() {
    if (!this._canPlay('interface', 'cmd-exec', 80)) return;
    this._tone({ type: 'sine', freqStart: 520, freqEnd: 580, duration: 0.055, gain: 0.09 });
  }

  playCommandConfirmation() {
    if (!this._canPlay('interface', 'cmd-ok', 120)) return;
    this._tone({ type: 'sine', freqStart: 587, duration: 0.06, gain: 0.1 });
    this._tone({ type: 'sine', freqStart: 880, delay: 0.065, duration: 0.11, gain: 0.11 });
  }

  playError() {
    if (!this._canPlay('interface', 'error', 180)) return;
    this._tone({ type: 'triangle', freqStart: 210, freqEnd: 175, duration: 0.09, gain: 0.12, filterFreq: 700 });
    this._tone({ type: 'triangle', freqStart: 175, freqEnd: 145, delay: 0.1, duration: 0.12, gain: 0.1, filterFreq: 600 });
  }

  playShutdown() {
    if (!this._canPlay('interface', 'shutdown', 300)) return;
    this._tone({ type: 'sine', freqStart: 260, freqEnd: 95, duration: 0.28, gain: 0.14 });
  }

  // =========================================================================
  // 2. Radar Events
  // =========================================================================

  playRadarActivation() {
    if (!this._canPlay('radar', 'radar-act', 250)) return;
    this._tone({ type: 'sine', freqStart: 260, freqEnd: 620, duration: 0.24, gain: 0.11, filterFreq: 1400 });
  }

  playRadarSweep() {
    if (!this._canPlay('radar', 'radar-sweep', 220)) return;
    this._tone({ type: 'sine', freqStart: 740, freqEnd: 690, duration: 0.13, gain: 0.09 });
  }

  playTargetDetection() {
    if (!this._canPlay('radar', 'target', 140)) return;
    this._tone({ type: 'sine', freqStart: 1180, freqEnd: 1480, duration: 0.08, gain: 0.09 });
  }

  // =========================================================================
  // 3. Voice Interface Events (Short, non-interfering)
  // =========================================================================

  playListening() {
    if (!this._canPlay('voice', 'voice-listen', 200)) return;
    this._tone({ type: 'sine', freqStart: 523, duration: 0.06, gain: 0.1 });
    this._tone({ type: 'sine', freqStart: 784, delay: 0.065, duration: 0.09, gain: 0.11 });
  }

  playVoiceRecognition() {
    if (!this._canPlay('voice', 'voice-rec', 180)) return;
    this._tone({ type: 'sine', freqStart: 660, duration: 0.055, gain: 0.09 });
    this._tone({ type: 'sine', freqStart: 990, delay: 0.06, duration: 0.09, gain: 0.1 });
  }

  // =========================================================================
  // 4. Notification & Alert Events
  // =========================================================================

  playNotification() {
    if (!this._canPlay('notifications', 'notify', 200)) return;
    this._tone({ type: 'sine', freqStart: 659, duration: 0.075, gain: 0.09 });
    this._tone({ type: 'sine', freqStart: 880, delay: 0.085, duration: 0.14, gain: 0.1 });
  }
}

export const audio = new JarvisAudioManager();
