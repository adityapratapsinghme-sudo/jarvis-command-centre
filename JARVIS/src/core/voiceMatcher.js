import { MODULES } from './provenance.js';
import { formatTime } from './telemetry.js';
import { preferences } from './preferences.js';
import { formatDuration } from './systemsProbe.js';

export const SUPPORTED_VOICE_COMMANDS = [
  'Open systems',
  'Open orbit',
  'Open earth',
  'Open radar',
  'Open terminal',
  'Show status',
  'What time is it?',
  'Go home'
];

/**
 * Deterministic local phrase matcher for supported voice & manual commands.
 * Does not use AI or claim arbitrary natural-language understanding.
 * @param {string} rawText
 * @returns {{ matched: true, action: string, label: string, route?: string, detail?: string } | { matched: false, reason: string }}
 */
export function matchVoiceCommand(rawText) {
  const normalized = rawText
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) {
    return { matched: false, reason: 'Empty input. Speak or enter a supported command.' };
  }

  if (/\bopen systems?\b/.test(normalized) || normalized === 'systems') {
    return { matched: true, action: 'navigate', route: 'systems', label: 'Opening 02 SYSTEMS' };
  }
  if (/\bopen orbit\b/.test(normalized) || normalized === 'orbit') {
    return { matched: true, action: 'navigate', route: 'orbit', label: 'Opening 03 ORBIT' };
  }
  if (/\bopen earth\b/.test(normalized) || normalized === 'earth') {
    return { matched: true, action: 'navigate', route: 'earth', label: 'Opening 04 EARTH' };
  }
  if (/\bopen radar\b/.test(normalized) || normalized === 'radar') {
    return { matched: true, action: 'navigate', route: 'radar', label: 'Opening 05 RADAR' };
  }
  if (/\bopen terminal\b/.test(normalized) || normalized === 'terminal') {
    return { matched: true, action: 'navigate', route: 'terminal', label: 'Opening 06 TERMINAL' };
  }
  if (/\bgo home\b/.test(normalized) || /\bopen command\b/.test(normalized) || normalized === 'home') {
    return { matched: true, action: 'navigate', route: 'command', label: 'Returning to 01 COMMAND' };
  }
  if (/\bshow status\b/.test(normalized) || normalized === 'status') {
    const activeCount = MODULES.filter((m) => m.active).length;
    const detail = `System nominal · ${navigator.onLine ? 'ONLINE' : 'OFFLINE'} · ${activeCount}/${MODULES.length} modules active · Uptime ${formatDuration(performance.now())}`;
    return { matched: true, action: 'status', label: 'System Status', detail };
  }
  if (/\bwhat time is it\b/.test(normalized) || normalized === 'time') {
    const now = new Date();
    const use24 = preferences.get().clockFormat === '24h';
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
    return {
      matched: true,
      action: 'time',
      label: 'Current Local Time',
      detail: `${formatTime(now, use24)} (${tz})`
    };
  }

  return {
    matched: false,
    reason: `Unrecognized phrase "${rawText.trim()}". Only predefined commands are supported.`
  };
}
