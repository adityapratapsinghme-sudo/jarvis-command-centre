import { bus } from './bus.js';

/**
 * Collects real browser-accessible telemetry and maintains an in-memory
 * operational activity buffer for the Phase 2 Command interface.
 */

const ACTIVITY_LIMIT = 5;

/**
 * Format a Date as HH:MM:SS (24-hour or 12-hour).
 * @param {Date} date
 * @param {boolean} [use24Hour]
 * @returns {string}
 */
export function formatTime(date, use24Hour = true) {
  const rawHours = date.getHours();
  const h = use24Hour ? rawHours : rawHours % 12 || 12;
  const hh = String(h).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  if (use24Hour) return `${hh}:${m}:${s}`;
  const period = rawHours >= 12 ? 'PM' : 'AM';
  return `${hh}:${m}:${s} ${period}`;
}

/**
 * Format a Date as HH:MM:SS in 24-hour local time.
 * @param {Date} date
 * @returns {string}
 */
export function formatTime24(date) {
  return formatTime(date, true);
}

/**
 * Format a Date as compact uppercase aerospace date: FRI 11 DEC 2026.
 * @param {Date} date
 * @returns {string}
 */
export function formatDateStamp(date) {
  const weekday = date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  const day = String(date.getDate()).padStart(2, '0');
  const month = date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  const year = date.getFullYear();
  return `${weekday} ${day} ${month} ${year}`;
}

/**
 * Derive an editorial greeting and operational context from local time.
 * @param {Date} date
 * @returns {{ salutation: string, watchLabel: string, summary: string }}
 */
export function getOperationalGreeting(date) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) {
    return {
      salutation: 'Good morning.',
      watchLabel: 'MORNING WATCH',
      summary:
        'Primary browser instrumentation is calibrated and nominal. Auxiliary subsystems remain staged for phased deployment.'
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      salutation: 'Good afternoon.',
      watchLabel: 'DAYLIGHT OPS',
      summary:
        'Command environment is operating within nominal cadence. Auxiliary subsystems remain staged for phased deployment.'
    };
  }
  if (hour >= 17 && hour < 22) {
    return {
      salutation: 'Good evening.',
      watchLabel: 'EVENING WATCH',
      summary:
        'Observatory HUD is synchronized to local telemetry. Six auxiliary subsystems are staged in standby.'
    };
  }
  return {
    salutation: 'Late watch active.',
    watchLabel: 'NIGHT WATCH',
    summary:
      'Low-luminance command mode engaged. Browser diagnostics are live; auxiliary subsystems remain staged.'
  };
}

/**
 * Read synchronous browser hardware, display, and network capabilities.
 * Returns explicit 'N/A' markers where the browser restricts access.
 */
export function readBrowserTelemetry() {
  const cores =
    typeof navigator.hardwareConcurrency === 'number'
      ? `${navigator.hardwareConcurrency} threads`
      : 'Restricted';

  const memory =
    typeof navigator.deviceMemory === 'number'
      ? `~${navigator.deviceMemory} GB`
      : 'Restricted';

  const dpr = window.devicePixelRatio ? window.devicePixelRatio.toFixed(1) : '1.0';
  const viewport = `${window.innerWidth} × ${window.innerHeight} @${dpr}x`;

  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  let linkQuality = 'Browser restricted';
  let linkDetail = 'Unavailable';

  if (conn) {
    const type = conn.effectiveType ? conn.effectiveType.toUpperCase() : 'UNKNOWN';
    const downlink = typeof conn.downlink === 'number' ? `${conn.downlink} Mbps` : null;
    const rtt = typeof conn.rtt === 'number' ? `${conn.rtt} ms` : null;
    linkQuality = [type, downlink].filter(Boolean).join(' · ') || 'Available';
    linkDetail = rtt ? `RTT ${rtt}` : 'Measured';
  }

  return {
    online: navigator.onLine,
    cores,
    coresSupported: typeof navigator.hardwareConcurrency === 'number',
    memory,
    memorySupported: typeof navigator.deviceMemory === 'number',
    viewport,
    linkQuality,
    linkDetail,
    linkSupported: Boolean(conn),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local'
  };
}

/**
 * Maintain a concise activity log reflecting real initialization & user sweeps.
 */
export class ActivityTracker {
  constructor() {
    const now = formatTime24(new Date());
    /** @type {Array<{ time: string, message: string, kind: 'LIVE' | 'SIM' | 'LOCAL' }>} */
    this.entries = [
      { time: now, message: 'Command shell initialized', kind: 'LOCAL' },
      { time: now, message: 'Browser telemetry probe verified', kind: 'LIVE' },
      { time: now, message: 'Harmonic aperture locked', kind: 'SIM' }
    ];
  }

  /**
   * Add a new entry and notify listeners.
   * @param {string} message
   * @param {'LIVE' | 'SIM' | 'LOCAL'} kind
   */
  record(message, kind = 'LOCAL') {
    const entry = {
      time: formatTime24(new Date()),
      message,
      kind
    };
    this.entries = [entry, ...this.entries].slice(0, ACTIVITY_LIMIT);
    bus.emit('activity:updated', { entries: this.entries });
    bus.emit('activity:recorded', { message, kind });
  }
}

/**
 * Lightweight frame-cadence sampler using requestAnimationFrame.
 */
export function startFrameMonitor(onSample) {
  let frames = 0;
  let lastReport = performance.now();
  let lastFrame = lastReport;
  let maxDelta = 0;
  let rafId = 0;
  let running = true;
  let firstSampleSent = false;

  function tick(now) {
    if (!running) return;
    const delta = now - lastFrame;
    lastFrame = now;
    if (delta > maxDelta && delta < 250) maxDelta = delta;
    frames += 1;

    const elapsed = now - lastReport;
    const threshold = firstSampleSent ? 1000 : 250;
    if (elapsed >= threshold && frames >= 3) {
      const fps = Math.min(240, Math.round((frames * 1000) / elapsed));
      const jitterMs = Math.max(0, maxDelta - 1000 / Math.max(fps, 1));
      onSample({ fps, jitterMs: Number(jitterMs.toFixed(1)) });
      firstSampleSent = true;
      frames = 0;
      maxDelta = 0;
      lastReport = now;
    }
    rafId = requestAnimationFrame(tick);
  }

  rafId = requestAnimationFrame(tick);

  return () => {
    running = false;
    cancelAnimationFrame(rafId);
  };
}
