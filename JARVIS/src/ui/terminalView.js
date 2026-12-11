import { audio } from '../core/audio.js';
import { ACCENT_PRESETS, preferences } from '../core/preferences.js';
import { MODULES, createProvenanceTag } from '../core/provenance.js';
import { formatDuration } from '../core/systemsProbe.js';
import { formatDateStamp, formatTime } from '../core/telemetry.js';

const HISTORY_KEY = 'jarvis.terminal.history.v1';
const MAX_HISTORY = 50;

const COMMAND_SPECS = [
  { name: 'help', usage: 'help', desc: 'Display all available commands' },
  { name: 'status', usage: 'status', desc: 'Display overall application status' },
  { name: 'time', usage: 'time', desc: 'Show current local and UTC time' },
  { name: 'date', usage: 'date', desc: 'Show current date' },
  { name: 'systems', usage: 'systems', desc: 'Open 02 SYSTEMS module' },
  { name: 'orbit', usage: 'orbit', desc: 'Open 03 ORBIT module' },
  { name: 'earth', usage: 'earth', desc: 'Open 04 EARTH module' },
  { name: 'radar', usage: 'radar', desc: 'Open 05 RADAR module' },
  { name: 'notes', usage: 'notes', desc: 'Open 07 DATA CORE notes' },
  { name: 'command', usage: 'command', desc: 'Return to 01 COMMAND' },
  { name: 'settings', usage: 'settings', desc: 'Open Interface Settings' },
  { name: 'theme', usage: 'theme [cyan|blue|amber]', desc: 'Display or switch accent theme' },
  { name: 'audio', usage: 'audio [on|off]', desc: 'Check or toggle system audio' },
  { name: 'clear', usage: 'clear', desc: 'Clear terminal output history' }
];

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY) : [];
  } catch {
    return [];
  }
}

function saveHistory(items) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Render the 06 TERMINAL local command interface (#/terminal).
 * @param {HTMLElement} container
 * @param {{
 *   activity: import('../core/telemetry.js').ActivityTracker,
 *   onNavigate: (id: string) => void,
 *   onReturn: () => void,
 *   onBack: () => void
 * }} ctx
 * @returns {() => void}
 */
export function renderTerminalView(container, ctx) {
  const root = document.createElement('section');
  root.className = 'terminal-canvas-layout';
  root.setAttribute('aria-label', 'Command Terminal');

  let cmdHistory = loadHistory();
  let historyCursor = -1;

  // =========================================================================
  // Header Bar
  // =========================================================================
  const headerBar = document.createElement('div');
  headerBar.className = 'orbit-header-bar';
  headerBar.innerHTML = `
    <div class="orbit-title-wrap">
      <div class="briefing-eyebrow">
        <span class="eyebrow-tick"></span>
        <span class="mono-label">Subsystem 06 // Local Command Interpreter</span>
      </div>
      <h1 class="staged-title">Command Terminal</h1>
    </div>
  `;

  const headerActions = document.createElement('div');
  headerActions.className = 'orbit-control-group';
  headerActions.appendChild(createProvenanceTag('LOCAL', 'Deterministic client-side command execution'));

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'drawer-action-btn';
  clearBtn.textContent = 'Clear Terminal';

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

  headerActions.append(clearBtn, backBtn, cmdBtn);
  headerBar.appendChild(headerActions);

  // =========================================================================
  // Terminal Frame (Output Stream + Autocomplete + Prompt)
  // =========================================================================
  const shell = document.createElement('div');
  shell.className = 'terminal-shell';

  const outputStream = document.createElement('div');
  outputStream.className = 'terminal-output';
  outputStream.setAttribute('role', 'log');
  outputStream.setAttribute('aria-live', 'polite');

  const suggestionsBar = document.createElement('div');
  suggestionsBar.className = 'terminal-suggestions';

  const promptForm = document.createElement('form');
  promptForm.className = 'terminal-prompt-row';
  promptForm.innerHTML = `
    <span class="terminal-caret" aria-hidden="true">&gt;</span>
    <input
      type="text"
      class="terminal-input"
      placeholder="Type a command (help, status, orbit, earth, radar, theme)…"
      autocomplete="off"
      spellcheck="false"
      aria-label="Terminal command input"
    />
    <button type="submit" class="sweep-trigger">Execute</button>
  `;
  const input = promptForm.querySelector('.terminal-input');

  shell.append(outputStream, suggestionsBar, promptForm);

  const footerHints = document.createElement('div');
  footerHints.className = 'earth-cursor-bar';
  footerHints.innerHTML = `
    <span class="mono-label">ENTER Execute · TAB Autocomplete · ↑/↓ History · CTRL+L Clear</span>
    <span class="mono-label">Local JS Interpreter (No AI API)</span>
  `;

  root.append(headerBar, shell, footerHints);
  container.replaceChildren(root);

  // =========================================================================
  // Output & Command Execution
  // =========================================================================
  function appendEntry(cmdText, lines, kind = 'normal') {
    const entry = document.createElement('div');
    entry.className = 'terminal-entry';
    entry.dataset.kind = kind;

    if (cmdText !== null) {
      const cmdLine = document.createElement('div');
      cmdLine.className = 'terminal-cmd-echo';
      cmdLine.textContent = `> ${cmdText}`;
      entry.appendChild(cmdLine);
    }

    for (const line of lines) {
      const p = document.createElement('div');
      p.className = 'terminal-out-line';
      p.textContent = line;
      entry.appendChild(p);
    }

    outputStream.appendChild(entry);
    outputStream.scrollTop = outputStream.scrollHeight;
  }

  function clearTerminal() {
    outputStream.replaceChildren();
    appendEntry(null, ['Terminal buffer cleared. Type "help" for available commands.'], 'muted');
  }

  clearBtn.addEventListener('click', () => {
    audio.playCommandExecution();
    clearTerminal();
    input?.focus();
  });

  function updateSuggestions() {
    const val = (input?.value || '').trim().toLowerCase();
    const token = val.split(/\s+/)[0] || '';
    const matches = token
      ? COMMAND_SPECS.filter((c) => c.name.startsWith(token))
      : COMMAND_SPECS.slice(0, 6);

    if (matches.length === 0) {
      suggestionsBar.innerHTML = `<span class="mono-label">No matching command</span>`;
      return;
    }

    suggestionsBar.replaceChildren(
      ...matches.slice(0, 6).map((spec) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'terminal-chip';
        b.textContent = spec.name;
        b.title = spec.desc;
        b.addEventListener('click', () => {
          if (input) {
            input.value = spec.name;
            input.focus();
            updateSuggestions();
          }
        });
        return b;
      })
    );
  }

  function runCommand(rawInput) {
    const trimmed = rawInput.trim();
    if (!trimmed) return;

    // Record in command history (deduplicate consecutive identical commands)
    if (cmdHistory[0] !== trimmed) {
      cmdHistory = [trimmed, ...cmdHistory].slice(0, MAX_HISTORY);
      saveHistory(cmdHistory);
    }
    historyCursor = -1;

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts[1]?.toLowerCase() || '';

    ctx.activity.record(`Terminal command: ${cmd}`, 'LOCAL');

    switch (cmd) {
      case 'help': {
        audio.playCommandConfirmation();
        appendEntry(
          trimmed,
          COMMAND_SPECS.map((c) => `${c.usage.padEnd(26, ' ')} — ${c.desc}`)
        );
        break;
      }

      case 'status': {
        audio.playCommandConfirmation();
        const p = preferences.get();
        const activeCount = MODULES.filter((m) => m.active).length;
        appendEntry(trimmed, [
          `SYSTEM      : J.A.R.V.I.S. Personal Command Centre`,
          `UPTIME      : ${formatDuration(performance.now())}`,
          `NETWORK     : ${navigator.onLine ? 'ONLINE' : 'OFFLINE'}`,
          `SUBSYSTEMS  : ${activeCount} / ${MODULES.length} active`,
          `THEME       : ${ACCENT_PRESETS[p.accent]?.label || p.accent} (${p.accent})`,
          `AUDIO       : ${p.audioEnabled ? `ACTIVE (${Math.round(p.audioVolume * 100)}%)` : 'MUTED'}`
        ]);
        break;
      }

      case 'time': {
        audio.playCommandConfirmation();
        const now = new Date();
        const use24 = preferences.get().clockFormat === '24h';
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
        const utc = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}:${String(now.getUTCSeconds()).padStart(2, '0')} UTC`;
        appendEntry(trimmed, [
          `LOCAL TIME  : ${formatTime(now, use24)} (${tz})`,
          `UTC TIME    : ${utc}`
        ]);
        break;
      }

      case 'date': {
        audio.playCommandConfirmation();
        const now = new Date();
        appendEntry(trimmed, [
          `DATE STAMP  : ${formatDateStamp(now)}`,
          `ISO DATE    : ${now.toISOString().slice(0, 10)}`
        ]);
        break;
      }

      case 'systems':
      case 'orbit':
      case 'earth':
      case 'radar':
      case 'command':
      case 'settings': {
        audio.playCommandConfirmation();
        appendEntry(trimmed, [`Navigating to ${cmd.toUpperCase()}…`]);
        setTimeout(() => ctx.onNavigate(cmd), 140);
        break;
      }

      case 'notes': {
        audio.playCommandConfirmation();
        appendEntry(trimmed, ['Navigating to 07 DATA CORE (notes)…']);
        setTimeout(() => ctx.onNavigate('data-core'), 140);
        break;
      }

      case 'clear': {
        audio.playCommandExecution();
        clearTerminal();
        break;
      }

      case 'theme': {
        if (!arg) {
          audio.playCommandConfirmation();
          const cur = preferences.get().accent;
          appendEntry(trimmed, [
            `CURRENT THEME : ${cur} (${ACCENT_PRESETS[cur]?.label})`,
            `AVAILABLE     : ${Object.entries(ACCENT_PRESETS)
              .map(([k, v]) => `${k} (${v.label})`)
              .join(' · ')}`,
            `USAGE         : theme <cyan|blue|amber>`
          ]);
        } else if (arg in ACCENT_PRESETS) {
          preferences.update({ accent: arg });
          audio.playCommandConfirmation();
          appendEntry(trimmed, [`Accent theme updated to ${ACCENT_PRESETS[arg].label} (${arg}).`]);
        } else {
          audio.playError();
          appendEntry(
            trimmed,
            [`Unknown theme "${arg}". Valid options: cyan, blue, amber.`],
            'error'
          );
        }
        break;
      }

      case 'audio': {
        if (!arg) {
          const p = preferences.get();
          audio.playCommandConfirmation();
          appendEntry(trimmed, [
            `AUDIO STATE : ${p.audioEnabled ? 'ACTIVE' : 'MUTED'} (${Math.round(p.audioVolume * 100)}%)`,
            `USAGE       : audio <on|off>`
          ]);
        } else if (arg === 'on') {
          preferences.update({ audioEnabled: true });
          audio.unlockAndEnable(true);
          appendEntry(trimmed, ['System audio enabled.']);
        } else if (arg === 'off') {
          preferences.update({ audioEnabled: false });
          audio.stopAll();
          appendEntry(trimmed, ['System audio muted.']);
        } else {
          audio.playError();
          appendEntry(trimmed, [`Invalid argument "${arg}". Use "audio on" or "audio off".`], 'error');
        }
        break;
      }

      default: {
        audio.playError();
        appendEntry(
          trimmed,
          [`Command not recognized: "${cmd}". Type "help" for available commands.`],
          'error'
        );
      }
    }
  }

  // Form Submit
  promptForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!input) return;
    const val = input.value;
    input.value = '';
    updateSuggestions();
    runCommand(val);
  });

  // Keybindings on Input (History Up/Down, Tab Autocomplete, Ctrl+L Clear)
  input?.addEventListener('input', updateSuggestions);
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') {
      if (cmdHistory.length === 0) return;
      e.preventDefault();
      historyCursor = Math.min(cmdHistory.length - 1, historyCursor + 1);
      input.value = cmdHistory[historyCursor];
      updateSuggestions();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyCursor <= 0) {
        historyCursor = -1;
        input.value = '';
      } else {
        historyCursor -= 1;
        input.value = cmdHistory[historyCursor];
      }
      updateSuggestions();
      return;
    }

    if (e.key === 'Tab') {
      const token = input.value.trim().toLowerCase();
      if (!token) return;
      const match = COMMAND_SPECS.find((c) => c.name.startsWith(token));
      if (match) {
        e.preventDefault();
        input.value = match.name;
        updateSuggestions();
      }
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      clearTerminal();
    }
  });

  // Initial welcome output
  appendEntry(null, [
    'J.A.R.V.I.S. Local Command Interpreter initialized.',
    'Type "help" to list commands, or use Tab to autocomplete.'
  ]);
  updateSuggestions();
  requestAnimationFrame(() => input?.focus());

  return () => {};
}
