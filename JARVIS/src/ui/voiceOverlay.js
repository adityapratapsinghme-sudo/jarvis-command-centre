import { audio } from '../core/audio.js';
import { createProvenanceTag } from '../core/provenance.js';
import { SUPPORTED_VOICE_COMMANDS, matchVoiceCommand } from '../core/voiceMatcher.js';

/**
 * Mount the browser-native Voice Command overlay (Web Speech API + manual text fallback).
 * Does not record or upload audio.
 * @param {{
 *   onNavigate: (routeId: string) => void,
 *   onActivity: (message: string, kind?: 'LIVE' | 'SIM' | 'LOCAL') => void
 * }} ctx
 */
export function mountVoiceOverlay(ctx) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const speechSupported = Boolean(SpeechRec);

  const backdrop = document.createElement('div');
  backdrop.className = 'overlay-backdrop';
  backdrop.hidden = true;

  const modal = document.createElement('section');
  modal.className = 'voice-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Voice Command Interface');
  modal.hidden = true;

  const header = document.createElement('div');
  header.className = 'drawer-header';
  const titleGroup = document.createElement('div');
  titleGroup.className = 'drawer-title-group';
  titleGroup.innerHTML = `<span class="mono-label">Voice Command Interface</span>`;
  titleGroup.appendChild(
    createProvenanceTag(
      speechSupported ? 'LIVE' : 'N/A',
      speechSupported ? 'Browser-native Web Speech API' : 'Web Speech API unsupported in this browser'
    )
  );

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'drawer-close-btn';
  closeBtn.setAttribute('aria-label', 'Close Voice Command Interface');
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', () => toggle(false));
  header.append(titleGroup, closeBtn);

  const body = document.createElement('div');
  body.className = 'voice-body';

  // State + Restrained Animated Waveform
  const statusRow = document.createElement('div');
  statusRow.className = 'voice-status-row';
  statusRow.innerHTML = `
    <span class="mono-label">State</span>
    <span class="voice-state-badge" data-state="idle">IDLE</span>
  `;

  const waveWrap = document.createElement('div');
  waveWrap.className = 'voice-wave-box';
  waveWrap.dataset.state = 'idle';
  const bars = Array.from({ length: 17 }, (_, i) => {
    const delay = (Math.abs(i - 8) * 0.08).toFixed(2);
    return `<span class="voice-bar" style="--bar-delay:${delay}s"></span>`;
  }).join('');
  waveWrap.innerHTML = `<div class="voice-bars" aria-hidden="true">${bars}</div>`;

  // Transcript & Confirmation Output
  const readout = document.createElement('div');
  readout.className = 'voice-readout';
  readout.innerHTML = `
    <div class="voice-transcript" data-field="transcript">
      ${
        speechSupported
          ? 'Press Activate Mic and speak a supported command, or use manual text input below.'
          : 'Browser-native voice recognition (Web Speech API) is unsupported in this browser. Manual text commands remain fully functional.'
      }
    </div>
    <div class="voice-confirmation" data-field="confirmation" hidden></div>
  `;

  // Microphone + Manual Text Controls
  const micRow = document.createElement('div');
  micRow.className = 'voice-mic-row';

  const micBtn = document.createElement('button');
  micBtn.type = 'button';
  micBtn.className = 'sweep-trigger';
  micBtn.disabled = !speechSupported;
  micBtn.textContent = speechSupported ? 'Activate Mic' : 'Mic Unsupported';

  micRow.appendChild(micBtn);

  const manualForm = document.createElement('form');
  manualForm.className = 'earth-search-bar';
  manualForm.innerHTML = `
    <input
      type="text"
      class="earth-search-input"
      placeholder="Manual command (e.g. Open orbit, Show status)…"
      aria-label="Manual voice command input"
    />
    <button type="submit" class="drawer-action-btn">Run</button>
  `;
  const manualInput = manualForm.querySelector('.earth-search-input');

  // Supported Phrases Reference
  const phrasesWrap = document.createElement('div');
  phrasesWrap.className = 'voice-phrases';
  phrasesWrap.innerHTML = `<span class="mono-label">Supported Phrases (Local Matcher)</span>`;
  const phraseChips = document.createElement('div');
  phraseChips.className = 'orbit-body-strip';
  for (const phrase of SUPPORTED_VOICE_COMMANDS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'terminal-chip';
    b.textContent = phrase;
    b.addEventListener('click', () => executeText(phrase, 'manual'));
    phraseChips.appendChild(b);
  }
  phrasesWrap.appendChild(phraseChips);

  body.append(statusRow, waveWrap, readout, micRow, manualForm, phrasesWrap);
  modal.append(header, body);
  document.body.append(backdrop, modal);

  const stateBadge = statusRow.querySelector('.voice-state-badge');
  const transcriptEl = readout.querySelector('[data-field="transcript"]');
  const confirmEl = readout.querySelector('[data-field="confirmation"]');

  /** @type {any} */
  let recognition = null;
  let isListening = false;

  function setState(state, message, confirmText = '') {
    const labels = {
      idle: 'IDLE',
      listening: 'LISTENING',
      detected: 'COMMAND DETECTED',
      executing: 'EXECUTING',
      error: 'ERROR'
    };
    if (stateBadge) {
      stateBadge.dataset.state = state;
      stateBadge.textContent = labels[state] || state.toUpperCase();
    }
    waveWrap.dataset.state = state;
    if (transcriptEl && message !== undefined) {
      transcriptEl.textContent = message;
    }
    if (confirmEl) {
      confirmEl.textContent = confirmText;
      confirmEl.hidden = !confirmText;
    }
  }

  function executeText(text, source = 'voice') {
    setState('detected', `Detected: "${text}"`);
    if (source === 'voice') {
      audio.playVoiceRecognition();
    }

    const result = matchVoiceCommand(text);
    if (!result.matched) {
      audio.playError();
      setState('error', result.reason);
      return;
    }

    setState('executing', `Recognized: "${text}"`, result.detail || result.label);
    audio.playCommandConfirmation();
    ctx.onActivity(`Voice command executed: ${text}`, source === 'voice' ? 'LIVE' : 'LOCAL');

    if (result.action === 'navigate' && result.route) {
      setTimeout(() => {
        toggle(false);
        ctx.onNavigate(result.route);
      }, 360);
    }
  }

  function stopListening() {
    if (recognition && isListening) {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors
      }
    }
    isListening = false;
    micBtn.textContent = speechSupported ? 'Activate Mic' : 'Mic Unsupported';
  }

  micBtn.addEventListener('click', () => {
    if (!SpeechRec) return;
    if (isListening) {
      stopListening();
      setState('idle', 'Listening cancelled.');
      return;
    }

    recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      isListening = true;
      micBtn.textContent = 'Stop Listening';
      setState('listening', 'Listening for a supported command…');
    };

    recognition.onresult = (event) => {
      isListening = false;
      micBtn.textContent = 'Activate Mic';
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      executeText(transcript, 'voice');
    };

    recognition.onerror = (event) => {
      isListening = false;
      micBtn.textContent = 'Activate Mic';
      audio.playError();
      const errMap = {
        'not-allowed': 'Microphone permission denied by browser.',
        'no-speech': 'No speech detected. Try again or use manual input.',
        'audio-capture': 'No microphone device found.',
        network: 'Browser speech service unavailable.'
      };
      setState('error', errMap[event.error] || `Speech recognition error (${event.error}).`);
    };

    recognition.onend = () => {
      if (isListening) {
        isListening = false;
        micBtn.textContent = 'Activate Mic';
      }
    };

    // Short audio cue before opening recognition so it does not interfere
    audio.playListening();
    setTimeout(() => {
      try {
        recognition.start();
      } catch {
        setState('error', 'Unable to start browser speech recognition.');
      }
    }, 180);
  });

  manualForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!manualInput) return;
    const val = manualInput.value.trim();
    if (!val) return;
    manualInput.value = '';
    executeText(val, 'manual');
  });

  function toggle(force) {
    const next = typeof force === 'boolean' ? force : modal.hidden;
    if (!next) {
      stopListening();
    } else {
      setState(
        'idle',
        speechSupported
          ? 'Press Activate Mic and speak a supported command, or use manual text input below.'
          : 'Browser-native voice recognition (Web Speech API) is unsupported in this browser. Manual text commands remain fully functional.'
      );
    }
    modal.hidden = !next;
    backdrop.hidden = !next;
  }

  backdrop.addEventListener('click', () => toggle(false));

  return {
    toggle,
    isOpen: () => !modal.hidden,
    close: () => toggle(false)
  };
}
