import { audio } from './core/audio.js';
import { bus } from './core/bus.js';
import { dataCore } from './core/dataStore.js';
import { notifications } from './core/notifications.js';
import { preferences } from './core/preferences.js';
import { MODULES, createProvenanceTag } from './core/provenance.js';
import { ActivityTracker, formatDateStamp, formatTime } from './core/telemetry.js';
import { renderCommandView, renderStagedView } from './ui/commandView.js';
import { renderDataCoreView } from './ui/dataCoreView.js';
import { renderEarthView } from './ui/earthView.js';
import { renderOrbitView } from './ui/orbitView.js';
import { mountOverlays } from './ui/overlays.js';
import { renderRadarView } from './ui/radarView.js';
import { renderSettingsView } from './ui/settingsView.js';
import { renderSystemsView } from './ui/systemsView.js';
import { renderTerminalView } from './ui/terminalView.js';
import { mountVoiceOverlay } from './ui/voiceOverlay.js';

/**
 * Bootstrap the J.A.R.V.I.S. Phase 4 Interactive Command Shell.
 */
function bootstrap() {
  const app = document.getElementById('app');
  if (!app) return;

  const sessionStartMs = Date.now();
  const activity = new ActivityTracker();
  const overlays = mountOverlays();
  const voiceOverlay = mountVoiceOverlay({
    onNavigate: (id) => navigate(id),
    onActivity: (msg, kind) => activity.record(msg, kind)
  });

  // Sync persisted rail collapse state on root
  function syncRailState() {
    app.dataset.railCollapsed = String(preferences.get().railCollapsed);
  }
  syncRailState();

  // -------------------------------------------------------------------------
  // 1. Top System Bar
  // -------------------------------------------------------------------------
  const topbar = document.createElement('header');
  topbar.className = 'topbar';

  const brandBtn = document.createElement('button');
  brandBtn.type = 'button';
  brandBtn.className = 'topbar-brand topbar-brand-btn';
  brandBtn.title = 'Return to Command (Key 1)';
  brandBtn.innerHTML = `
    <svg class="brand-mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.2" opacity="0.45" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
      <path d="M12 1.5V6M12 18V22.5M1.5 12H6M18 12H22.5" stroke="currentColor" stroke-width="1.2" />
    </svg>
    <span class="brand-title">J.A.R.V.I.S.</span>
    <span class="brand-divider"></span>
    <span class="brand-subtitle">PERSONAL COMMAND CENTRE</span>
  `;
  brandBtn.addEventListener('click', () => navigate('command'));

  const topTelemetry = document.createElement('div');
  topTelemetry.className = 'topbar-telemetry';

  const dateEl = document.createElement('span');
  dateEl.className = 'topbar-date';

  const timeEl = document.createElement('span');
  timeEl.className = 'topbar-time';

  const sep1 = document.createElement('span');
  sep1.className = 'topbar-separator';

  const sep2 = document.createElement('span');
  sep2.className = 'topbar-separator';

  const sep3 = document.createElement('span');
  sep3.className = 'topbar-separator';

  const connPill = document.createElement('div');
  connPill.className = 'connection-pill';
  connPill.innerHTML = `<span class="connection-dot"></span><span data-role="conn-label">ONLINE</span>`;
  connPill.appendChild(createProvenanceTag('LIVE', 'Browser navigator.onLine status'));

  // Action Controls in Topbar
  const topActions = document.createElement('div');
  topActions.className = 'topbar-actions';

  const voiceBtn = document.createElement('button');
  voiceBtn.type = 'button';
  voiceBtn.className = 'topbar-action-btn';
  voiceBtn.title = 'Voice Command Interface (V)';
  voiceBtn.textContent = 'VOICE';
  voiceBtn.addEventListener('click', () => {
    overlays.closeAll();
    voiceOverlay.toggle();
  });

  const audioBtn = document.createElement('button');
  audioBtn.type = 'button';
  audioBtn.className = 'topbar-action-btn';
  audioBtn.title = 'Toggle System Audio (M)';
  audioBtn.addEventListener('click', toggleMasterAudio);

  const alertsBtn = document.createElement('button');
  alertsBtn.type = 'button';
  alertsBtn.className = 'topbar-action-btn';
  alertsBtn.title = 'Notification Centre (N)';
  alertsBtn.innerHTML = `
    <span class="action-label">ALERTS</span>
    <span class="action-badge" data-role="unread-badge">0</span>
  `;
  alertsBtn.addEventListener('click', () => overlays.toggleNotifications());

  const shortcutsBtn = document.createElement('button');
  shortcutsBtn.type = 'button';
  shortcutsBtn.className = 'topbar-action-btn';
  shortcutsBtn.title = 'Keyboard Shortcuts (?)';
  shortcutsBtn.textContent = '?';
  shortcutsBtn.addEventListener('click', () => overlays.toggleShortcuts());

  const settingsBtn = document.createElement('button');
  settingsBtn.type = 'button';
  settingsBtn.className = 'topbar-action-btn';
  settingsBtn.title = 'Interface Settings (S)';
  settingsBtn.textContent = 'CONFIG';
  settingsBtn.addEventListener('click', () => {
    if (getRouteFromHash() === 'settings') {
      goBack();
    } else {
      navigate('settings');
    }
  });

  topActions.append(voiceBtn, audioBtn, alertsBtn, shortcutsBtn, settingsBtn);
  topTelemetry.append(dateEl, sep1, timeEl, sep2, connPill, sep3, topActions);
  topbar.append(brandBtn, topTelemetry);

  // -------------------------------------------------------------------------
  // 2. Collapsible Subtle Navigation Rail
  // -------------------------------------------------------------------------
  const rail = document.createElement('nav');
  rail.className = 'nav-rail';
  rail.setAttribute('aria-label', 'Primary Subsystems');

  const navTop = document.createElement('div');
  navTop.className = 'nav-top';

  const navHeadingRow = document.createElement('div');
  navHeadingRow.className = 'nav-section-heading';
  navHeadingRow.innerHTML = `<span class="mono-label nav-heading-text">Subsystems</span>`;

  const collapseBtn = document.createElement('button');
  collapseBtn.type = 'button';
  collapseBtn.className = 'rail-collapse-btn';
  collapseBtn.title = 'Toggle navigation rail ([)';
  collapseBtn.setAttribute('aria-label', 'Toggle navigation rail');
  collapseBtn.addEventListener('click', () => {
    preferences.update({ railCollapsed: !preferences.get().railCollapsed });
  });
  navHeadingRow.appendChild(collapseBtn);

  const navList = document.createElement('ul');
  navList.className = 'nav-list';

  /** @type {Map<string, HTMLButtonElement>} */
  const navButtons = new Map();

  for (const mod of MODULES) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nav-item-btn';
    btn.dataset.module = mod.id;
    btn.title = `${mod.code} ${mod.name} — ${mod.descriptor} (Key ${Number(mod.code)})`;
    btn.innerHTML = `
      <span class="nav-index">${mod.code}</span>
      <span class="nav-label">${mod.name}</span>
      <span class="nav-stage-dot" aria-hidden="true"></span>
    `;
    btn.addEventListener('click', () => navigate(mod.id));
    navButtons.set(mod.id, btn);
    li.appendChild(btn);
    navList.appendChild(li);
  }

  navTop.append(navHeadingRow, navList);

  const navFooter = document.createElement('div');
  navFooter.className = 'nav-footer';

  const railSettingsBtn = document.createElement('button');
  railSettingsBtn.type = 'button';
  railSettingsBtn.className = 'nav-footer-btn';
  railSettingsBtn.title = 'Open Settings (S)';
  railSettingsBtn.innerHTML = `<span class="mono-label">Settings</span><span class="nav-footer-key">S</span>`;
  railSettingsBtn.addEventListener('click', () => navigate('settings'));

  const navMeta = document.createElement('div');
  navMeta.className = 'nav-footer-meta';
  navMeta.innerHTML = `
    <span>BUILD // PHASE 03</span>
    <span>ENGINE // NATIVE ES</span>
  `;

  navFooter.append(railSettingsBtn, navMeta);
  rail.append(navTop, navFooter);

  // -------------------------------------------------------------------------
  // 3. Main Workspace Viewport
  // -------------------------------------------------------------------------
  const workspace = document.createElement('main');
  workspace.className = 'workspace';

  app.replaceChildren(topbar, rail, workspace);

  // -------------------------------------------------------------------------
  // Header Clock, Unread Badge & Connection Sync
  // -------------------------------------------------------------------------
  function syncHeaderClock() {
    const d = new Date();
    const use24 = preferences.get().clockFormat === '24h';
    dateEl.textContent = formatDateStamp(d);
    timeEl.textContent = formatTime(d, use24);
  }

  function syncConnection() {
    const online = navigator.onLine;
    connPill.dataset.online = String(online);
    const label = connPill.querySelector('[data-role="conn-label"]');
    if (label) label.textContent = online ? 'ONLINE' : 'OFFLINE';
  }

  function syncUnreadBadge() {
    const count = notifications.unreadCount();
    const badge = alertsBtn.querySelector('[data-role="unread-badge"]');
    if (badge) {
      badge.textContent = String(count);
      badge.hidden = count === 0;
    }
    alertsBtn.dataset.hasUnread = String(count > 0);
  }

  function toggleMasterAudio() {
    const next = !preferences.get().audioEnabled;
    preferences.update({ audioEnabled: next });
    if (next) {
      audio.unlockAndEnable(true);
    } else {
      audio.stopAll();
    }
  }

  function syncAudioButton() {
    const enabled = preferences.get().audioEnabled;
    audioBtn.textContent = enabled ? 'AUDIO ON' : 'AUDIO OFF';
    audioBtn.setAttribute('aria-pressed', String(enabled));
  }

  function syncCollapseButton() {
    const collapsed = preferences.get().railCollapsed;
    collapseBtn.textContent = collapsed ? '»' : '«';
    collapseBtn.setAttribute('aria-expanded', String(!collapsed));
  }

  syncHeaderClock();
  syncConnection();
  syncUnreadBadge();
  syncAudioButton();
  syncCollapseButton();

  setInterval(syncHeaderClock, 1000);
  window.addEventListener('online', syncConnection);
  window.addEventListener('offline', syncConnection);
  window.addEventListener('beforeunload', () => audio.playShutdown());

  bus.on('notifications:changed', syncUnreadBadge);
  bus.on('activity:recorded', ({ message, kind }) => {
    dataCore.recordEvent(message, kind);
  });
  bus.on('overlay:notifications', ({ open }) => {
    alertsBtn.setAttribute('aria-pressed', String(open));
  });
  bus.on('preferences:changed', () => {
    syncRailState();
    syncCollapseButton();
    syncAudioButton();
    syncHeaderClock();
  });

  // -------------------------------------------------------------------------
  // Hash Router & Smooth Module Transitions
  // -------------------------------------------------------------------------
  let cleanupView = () => {};
  let currentRoute = null;

  function getRouteFromHash() {
    const raw = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
    if (raw === 'settings') return 'settings';
    return MODULES.find((m) => m.id === raw) ? raw : 'command';
  }

  function navigate(routeId) {
    overlays.closeAll();
    voiceOverlay.close();
    const targetHash = `#/${routeId}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      renderRoute(routeId);
    }
  }

  function goBack() {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigate('command');
    }
  }

  function renderRoute(routeId) {
    if (routeId === currentRoute) return;
    const isSwitch = currentRoute !== null;
    currentRoute = routeId;
    cleanupView();

    if (isSwitch) {
      audio.playModuleActivation();
    }

    for (const [id, btn] of navButtons.entries()) {
      if (id === routeId) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    }

    settingsBtn.setAttribute('aria-pressed', String(routeId === 'settings'));
    railSettingsBtn.setAttribute('aria-current', routeId === 'settings' ? 'page' : 'false');

    // Trigger subtle workspace transition
    workspace.classList.remove('is-entering');
    void workspace.offsetWidth;
    workspace.classList.add('is-entering');

    if (routeId === 'settings') {
      cleanupView = renderSettingsView(workspace, {
        onReturn: () => navigate('command'),
        onBack: goBack
      });
      return;
    }

    const mod = MODULES.find((m) => m.id === routeId) || MODULES[0];
    dataCore.recordModuleVisit(mod.id, `${mod.code} ${mod.name}`);
    if (isSwitch) {
      dataCore.recordEvent(`Opened ${mod.code} ${mod.name}`, 'LOCAL');
    }

    if (mod.id === 'command') {
      cleanupView = renderCommandView(workspace, {
        activity,
        onNavigate: navigate
      });
    } else if (mod.id === 'systems') {
      cleanupView = renderSystemsView(workspace, {
        activity,
        sessionStartMs,
        onReturn: () => navigate('command'),
        onBack: goBack
      });
    } else if (mod.id === 'orbit') {
      cleanupView = renderOrbitView(workspace, {
        activity,
        onReturn: () => navigate('command'),
        onBack: goBack
      });
    } else if (mod.id === 'earth') {
      cleanupView = renderEarthView(workspace, {
        activity,
        onReturn: () => navigate('command'),
        onBack: goBack
      });
    } else if (mod.id === 'radar') {
      cleanupView = renderRadarView(workspace, {
        activity,
        onReturn: () => navigate('command'),
        onBack: goBack
      });
    } else if (mod.id === 'terminal') {
      cleanupView = renderTerminalView(workspace, {
        activity,
        onNavigate: navigate,
        onReturn: () => navigate('command'),
        onBack: goBack
      });
    } else if (mod.id === 'data-core') {
      cleanupView = renderDataCoreView(workspace, {
        sessionStartMs,
        onNavigate: navigate,
        onReturn: () => navigate('command'),
        onBack: goBack
      });
    } else {
      cleanupView = renderStagedView(workspace, mod, {
        onReturn: () => navigate('command'),
        onBack: goBack
      });
    }
  }

  window.addEventListener('hashchange', () => renderRoute(getRouteFromHash()));

  // -------------------------------------------------------------------------
  // Global Keyboard Shortcuts
  // -------------------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

    if (e.key === 'Escape') {
      if (voiceOverlay.isOpen()) {
        voiceOverlay.close();
        return;
      }
      if (overlays.closeAll()) return;
      if (getRouteFromHash() !== 'command') {
        navigate('command');
      }
      return;
    }

    if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
      e.preventDefault();
      overlays.toggleShortcuts();
      return;
    }

    if (e.key === '[') {
      e.preventDefault();
      preferences.update({ railCollapsed: !preferences.get().railCollapsed });
      return;
    }

    const lower = e.key.toLowerCase();
    if (lower === 'n') {
      e.preventDefault();
      overlays.toggleNotifications();
      return;
    }

    if (lower === 'm') {
      e.preventDefault();
      toggleMasterAudio();
      return;
    }

    if (lower === 'v') {
      e.preventDefault();
      overlays.closeAll();
      voiceOverlay.toggle();
      return;
    }

    if (lower === 's') {
      e.preventDefault();
      if (getRouteFromHash() === 'settings') {
        goBack();
      } else {
        navigate('settings');
      }
      return;
    }

    if (e.key === ' ' && getRouteFromHash() === 'command' && !overlays.isAnyOpen()) {
      if (!(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        bus.emit('command:sweep');
      }
      return;
    }

    const idx = Number(e.key) - 1;
    if (idx >= 0 && idx < MODULES.length) {
      navigate(MODULES[idx].id);
    }
  });

  renderRoute(getRouteFromHash());

  // Reveal cleanly once initial DOM is mounted (with rAF + immediate fallback)
  requestAnimationFrame(() => {
    app.dataset.ready = 'true';
  });
  setTimeout(() => {
    app.dataset.ready = 'true';
  }, 50);
}

bootstrap();
