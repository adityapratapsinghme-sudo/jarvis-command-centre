import { formatTime } from './telemetry.js';

/**
 * Parse browser name and version honestly using UA-CH (when available)
 * with a minimal User-Agent fallback.
 * @returns {{ name: string, version: string, platform: string, supported: boolean }}
 */
export function detectBrowserEnvironment() {
  let name = 'Unknown';
  let version = 'Unavailable';
  let platform = 'Unavailable';

  const uaData = navigator.userAgentData;
  if (uaData && Array.isArray(uaData.brands) && uaData.brands.length > 0) {
    const meaningful =
      uaData.brands.find((b) => !/Not.?A.?Brand|Chromium/i.test(b.brand)) ||
      uaData.brands.find((b) => /Chromium/i.test(b.brand)) ||
      uaData.brands[0];
    if (meaningful) {
      name = meaningful.brand;
      version = meaningful.version || 'Unavailable';
    }
    if (uaData.platform) {
      platform = uaData.platform;
    }
  }

  const ua = navigator.userAgent || '';
  if (name === 'Unknown' || /Not/i.test(name)) {
    const patterns = [
      ['Microsoft Edge', /Edg\/([\d.]+)/],
      ['Chrome', /Chrome\/([\d.]+)/],
      ['Firefox', /Firefox\/([\d.]+)/],
      ['Safari', /Version\/([\d.]+).*Safari/]
    ];
    for (const [label, regex] of patterns) {
      const m = ua.match(regex);
      if (m) {
        name = label;
        version = m[1];
        break;
      }
    }
  }

  if (platform === 'Unavailable' && navigator.platform) {
    platform = navigator.platform;
  }

  return {
    name,
    version,
    platform,
    supported: name !== 'Unknown'
  };
}

/**
 * Format duration in milliseconds as HH:MM:SS.
 * @param {number} ms
 * @returns {string}
 */
export function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

/**
 * Format seconds (e.g. battery charging/discharging time) cleanly.
 * @param {number} sec
 * @returns {string}
 */
function formatRemainingSeconds(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return 'Calculating';
  const hrs = Math.floor(sec / 3600);
  const mins = Math.round((sec % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

/**
 * Probe synchronous browser, display, memory, timing, and network metrics.
 */
export function probeSystemSnapshot() {
  const env = detectBrowserEnvironment();
  const dpr = window.devicePixelRatio ? window.devicePixelRatio.toFixed(1) : '1.0';

  const screenRes =
    window.screen && typeof window.screen.width === 'number'
      ? `${window.screen.width} × ${window.screen.height}`
      : 'Unavailable';

  const colorDepth =
    window.screen && typeof window.screen.colorDepth === 'number'
      ? `${window.screen.colorDepth}-bit`
      : 'Unavailable';

  const viewport = `${window.innerWidth} × ${window.innerHeight} @${dpr}x`;

  const cores =
    typeof navigator.hardwareConcurrency === 'number'
      ? `${navigator.hardwareConcurrency} threads`
      : 'Restricted';

  const deviceMemory =
    typeof navigator.deviceMemory === 'number'
      ? `~${navigator.deviceMemory} GB`
      : 'Restricted';

  // JS Heap Memory (non-standard, Chromium-only)
  const mem = performance && performance.memory ? performance.memory : null;
  const memoryInfo = mem
    ? {
        supported: true,
        usedMB: (mem.usedJSHeapSize / (1024 * 1024)).toFixed(1),
        totalMB: (mem.totalJSHeapSize / (1024 * 1024)).toFixed(1),
        limitMB: (mem.jsHeapSizeLimit / (1024 * 1024)).toFixed(0),
        ratio: mem.jsHeapSizeLimit > 0 ? mem.usedJSHeapSize / mem.jsHeapSizeLimit : 0
      }
    : {
        supported: false,
        usedMB: null,
        totalMB: null,
        limitMB: null,
        ratio: 0
      };

  // Navigation Timing
  let domReadyMs = null;
  let loadMs = null;
  try {
    const navEntries = performance.getEntriesByType('navigation');
    if (navEntries && navEntries.length > 0) {
      const nav = navEntries[0];
      if (nav.domContentLoadedEventEnd > 0) {
        domReadyMs = Math.round(nav.domContentLoadedEventEnd);
      }
      if (nav.loadEventEnd > 0) {
        loadMs = Math.round(nav.loadEventEnd);
      }
    }
  } catch {
    // Ignore if navigation timing is unavailable
  }

  // Network Information API
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const network = {
    online: navigator.onLine,
    supported: Boolean(conn),
    type: conn && conn.type ? conn.type.toUpperCase() : 'Restricted',
    effectiveType: conn && conn.effectiveType ? conn.effectiveType.toUpperCase() : 'Restricted',
    downlink: conn && typeof conn.downlink === 'number' ? `${conn.downlink} Mbps` : 'Restricted',
    rtt: conn && typeof conn.rtt === 'number' ? `${conn.rtt} ms` : 'Restricted',
    saveData: conn && typeof conn.saveData === 'boolean' ? (conn.saveData ? 'Enabled' : 'Off') : 'Restricted'
  };

  return {
    env,
    screenRes,
    colorDepth,
    viewport,
    cores,
    coresSupported: typeof navigator.hardwareConcurrency === 'number',
    deviceMemory,
    deviceMemorySupported: typeof navigator.deviceMemory === 'number',
    memoryInfo,
    domReadyMs,
    loadMs,
    network,
    probedAt: formatTime(new Date(), true)
  };
}

/**
 * Probe Battery Status API asynchronously where supported.
 * Returns clean fallback when unsupported or denied.
 */
export async function probeBattery() {
  if (typeof navigator.getBattery !== 'function') {
    return {
      supported: false,
      level: 'Unsupported',
      state: 'API Unavailable',
      remaining: 'Browser restricted',
      manager: null
    };
  }

  try {
    const manager = await navigator.getBattery();
    const pct = `${Math.round(manager.level * 100)}%`;
    const state = manager.charging ? 'Charging' : 'Discharging';
    const remaining = manager.charging
      ? manager.chargingTime === Infinity
        ? 'Full / trickle'
        : `${formatRemainingSeconds(manager.chargingTime)} to full`
      : manager.dischargingTime === Infinity
      ? 'Estimating'
      : `${formatRemainingSeconds(manager.dischargingTime)} left`;

    return {
      supported: true,
      level: pct,
      state,
      remaining,
      manager
    };
  } catch {
    return {
      supported: false,
      level: 'Unavailable',
      state: 'Access Denied',
      remaining: 'Browser restricted',
      manager: null
    };
  }
}

/**
 * Observe long tasks (>50ms) via PerformanceObserver where supported.
 * @param {(stats: { supported: boolean, count: number, maxMs: number }) => void} onUpdate
 * @returns {() => void}
 */
export function observeLongTasks(onUpdate) {
  const supported =
    typeof PerformanceObserver === 'function' &&
    Array.isArray(PerformanceObserver.supportedEntryTypes) &&
    PerformanceObserver.supportedEntryTypes.includes('longtask');

  if (!supported) {
    onUpdate({ supported: false, count: 0, maxMs: 0 });
    return () => {};
  }

  let count = 0;
  let maxMs = 0;

  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      count += 1;
      if (entry.duration > maxMs) maxMs = Math.round(entry.duration);
    }
    onUpdate({ supported: true, count, maxMs });
  });

  try {
    observer.observe({ entryTypes: ['longtask'] });
    onUpdate({ supported: true, count, maxMs });
  } catch {
    onUpdate({ supported: false, count: 0, maxMs: 0 });
  }

  return () => observer.disconnect();
}
