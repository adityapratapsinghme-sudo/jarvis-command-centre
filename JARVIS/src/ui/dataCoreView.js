import { audio } from '../core/audio.js';
import { bus } from '../core/bus.js';
import { NOTE_CATEGORIES, dataCore } from '../core/dataStore.js';
import { notifications } from '../core/notifications.js';
import { ACCENT_PRESETS, preferences } from '../core/preferences.js';
import { createProvenanceTag } from '../core/provenance.js';
import { formatDuration } from '../core/systemsProbe.js';

/**
 * Render the 07 DATA CORE local personal information management centre (#/data-core).
 * @param {HTMLElement} container
 * @param {{
 *   sessionStartMs: number,
 *   onNavigate: (id: string) => void,
 *   onReturn: () => void,
 *   onBack: () => void
 * }} ctx
 * @returns {() => void}
 */
export function renderDataCoreView(container, ctx) {
  const root = document.createElement('section');
  root.className = 'datacore-canvas-layout';
  root.setAttribute('aria-label', 'Data Core Personal Information Centre');

  let activeTab = 'notes'; // 'notes' | 'logs' | 'settings' | 'session'
  let notesCache = [];
  let eventsCache = [];

  // Notes filter & edit state
  let noteSearch = '';
  let noteCategory = 'All';
  let editingNoteId = null;
  let editingCreatedAt = null;
  let pendingDeleteNoteId = null;

  // Event logs filter state
  let logFilterKind = 'ALL';
  let logSearch = '';
  let pendingClearLogs = false;

  // =========================================================================
  // Left / Main Column
  // =========================================================================
  const colMain = document.createElement('div');
  colMain.className = 'editorial-col datacore-main';

  const headerBar = document.createElement('div');
  headerBar.className = 'orbit-header-bar';
  headerBar.innerHTML = `
    <div class="orbit-title-wrap">
      <div class="briefing-eyebrow">
        <span class="eyebrow-tick"></span>
        <span class="mono-label">Subsystem 07 // Local Information Vault</span>
      </div>
      <h1 class="staged-title">Data Core</h1>
    </div>
  `;

  const headerMeta = document.createElement('div');
  headerMeta.className = 'orbit-control-group';
  headerMeta.appendChild(createProvenanceTag('LOCAL', 'IndexedDB & LocalStorage persistence'));

  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.className = 'sweep-trigger';
  exportBtn.textContent = 'Export JSON';
  exportBtn.addEventListener('click', handleExport);
  headerMeta.appendChild(exportBtn);
  headerBar.appendChild(headerMeta);

  // Sub-Navigation Tabs
  const tabBar = document.createElement('div');
  tabBar.className = 'datacore-tabs';
  tabBar.setAttribute('role', 'tablist');
  const TAB_DEFS = [
    { id: 'notes', label: 'Notes' },
    { id: 'logs', label: 'Event Logs' },
    { id: 'settings', label: 'Saved Settings' },
    { id: 'session', label: 'Session Info' }
  ];
  /** @type {Map<string, HTMLButtonElement>} */
  const tabBtns = new Map();
  for (const t of TAB_DEFS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'datacore-tab-btn';
    b.textContent = t.label;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(t.id === activeTab));
    b.addEventListener('click', () => {
      activeTab = t.id;
      for (const [id, btn] of tabBtns.entries()) {
        btn.setAttribute('aria-selected', String(id === activeTab));
      }
      audio.playButtonClick();
      renderTabContent();
    });
    tabBtns.set(t.id, b);
    tabBar.appendChild(b);
  }

  const tabContent = document.createElement('div');
  tabContent.className = 'datacore-tab-body';

  colMain.append(headerBar, tabBar, tabContent);

  // =========================================================================
  // Right Column: Vault Summary, Recent Modules & Actions
  // =========================================================================
  const colSide = document.createElement('aside');
  colSide.className = 'editorial-col col-telemetry datacore-side';
  colSide.setAttribute('aria-label', 'Vault Summary and Session Overview');

  const sideStack = document.createElement('div');
  sideStack.className = 'telemetry-stack';

  // Vault Summary
  const vaultSec = document.createElement('section');
  vaultSec.className = 'telemetry-section';
  const vaultHeader = document.createElement('div');
  vaultHeader.className = 'section-header';
  vaultHeader.innerHTML = `<span class="mono-label">Storage Vault</span>`;
  vaultHeader.appendChild(createProvenanceTag('LOCAL', 'Client-side persistent storage'));

  const vaultList = document.createElement('div');
  vaultList.className = 'kv-list';
  vaultList.innerHTML = `
    <div class="kv-row">
      <span class="kv-key">Notes Engine</span>
      <span class="kv-val">${'indexedDB' in window ? 'IndexedDB' : 'LocalStorage'}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Stored Notes</span>
      <span class="kv-val" data-field="side-notes">0</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Persisted Events</span>
      <span class="kv-val" data-field="side-events">0</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Session Duration</span>
      <span class="kv-val" data-field="side-session">${formatDuration(Date.now() - ctx.sessionStartMs)}</span>
    </div>
    <div class="kv-row">
      <span class="kv-key">Module Opens</span>
      <span class="kv-val" data-field="side-opens">0</span>
    </div>
  `;
  vaultSec.append(vaultHeader, vaultList);

  // Recently Visited Modules
  const recentSec = document.createElement('section');
  recentSec.className = 'telemetry-section';
  const recentHeader = document.createElement('div');
  recentHeader.className = 'section-header';
  recentHeader.innerHTML = `<span class="mono-label">Recent Subsystems</span>`;
  const recentList = document.createElement('div');
  recentList.className = 'kv-list';
  recentSec.append(recentHeader, recentList);

  sideStack.append(vaultSec, recentSec);

  const navRow = document.createElement('div');
  navRow.className = 'staged-actions';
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

  navRow.append(backBtn, cmdBtn);
  colSide.append(sideStack, navRow);

  root.append(colMain, colSide);
  container.replaceChildren(root);

  // =========================================================================
  // Export Handler
  // =========================================================================
  async function handleExport() {
    try {
      const bundle = await dataCore.exportBundle();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `jarvis-data-core-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      audio.playCommandConfirmation();
      dataCore.recordEvent('Data Core JSON export generated', 'LOCAL');
      notifications.push({
        title: 'Data Export Complete',
        message: `Exported ${bundle.notes.length} notes and ${bundle.events.length} events.`,
        kind: 'LOCAL'
      });
    } catch {
      audio.playError();
      notifications.push({
        title: 'Export Failed',
        message: 'Unable to serialize local Data Core records.',
        kind: 'LOCAL'
      });
    }
  }

  // =========================================================================
  // Side Summary Sync
  // =========================================================================
  function syncSideSummary() {
    const usage = dataCore.getUsage();
    const notesEl = vaultList.querySelector('[data-field="side-notes"]');
    const evEl = vaultList.querySelector('[data-field="side-events"]');
    const opEl = vaultList.querySelector('[data-field="side-opens"]');
    if (notesEl) notesEl.textContent = String(notesCache.length);
    if (evEl) evEl.textContent = String(eventsCache.length);
    if (opEl) opEl.textContent = String(usage.totalOpens || 0);

    const recent = usage.recentModules || [];
    if (recent.length === 0) {
      recentList.innerHTML = `<span class="mono-label">No module history yet</span>`;
      return;
    }
    recentList.replaceChildren(
      ...recent.slice(0, 5).map((m) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'kv-row recent-mod-btn';
        row.innerHTML = `
          <span class="kv-key">${m.name}</span>
          <span class="kv-val">${m.time}</span>
        `;
        row.addEventListener('click', () => ctx.onNavigate(m.id));
        return row;
      })
    );
  }

  // =========================================================================
  // Tab Renderers
  // =========================================================================
  function renderTabContent() {
    if (activeTab === 'notes') renderNotesTab();
    else if (activeTab === 'logs') renderLogsTab();
    else if (activeTab === 'settings') renderSettingsTab();
    else renderSessionTab();
  }

  function renderNotesTab() {
    const wrap = document.createElement('div');
    wrap.className = 'datacore-panel-stack';

    // 1. Create / Edit Note Form
    const form = document.createElement('form');
    form.className = 'note-editor';
    const editingNote = editingNoteId ? notesCache.find((n) => n.id === editingNoteId) : null;

    form.innerHTML = `
      <div class="note-editor-top">
        <input
          type="text"
          class="earth-search-input note-title-input"
          placeholder="Note title…"
          aria-label="Note title"
          value="${editingNote ? escapeHtml(editingNote.title) : ''}"
        />
        <select class="compare-select note-cat-select" aria-label="Note category">
          ${NOTE_CATEGORIES.map(
            (c) =>
              `<option value="${c}" ${
                (editingNote ? editingNote.category : 'General') === c ? 'selected' : ''
              }>${c}</option>`
          ).join('')}
        </select>
      </div>
      <textarea
        class="note-textarea"
        rows="3"
        placeholder="Write technical note, log entry, or observation…"
        aria-label="Note content"
      >${editingNote ? escapeHtml(editingNote.body) : ''}</textarea>
      <div class="note-editor-actions">
        <span class="mono-label note-form-error" hidden></span>
        <div class="orbit-control-group">
          ${
            editingNote
              ? `<button type="button" class="drawer-action-btn" data-action="cancel-edit">Cancel</button>`
              : ''
          }
          <button type="submit" class="sweep-trigger">${editingNote ? 'Save Changes' : 'Save Note'}</button>
        </div>
      </div>
    `;

    const titleIn = form.querySelector('.note-title-input');
    const catSel = form.querySelector('.note-cat-select');
    const bodyIn = form.querySelector('.note-textarea');
    const errEl = form.querySelector('.note-form-error');
    const cancelEditBtn = form.querySelector('[data-action="cancel-edit"]');

    cancelEditBtn?.addEventListener('click', () => {
      editingNoteId = null;
      editingCreatedAt = null;
      renderNotesTab();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = titleIn.value.trim();
      const body = bodyIn.value.trim();
      if (!title || !body) {
        if (errEl) {
          errEl.textContent = 'Both title and note content are required.';
          errEl.hidden = false;
        }
        audio.playError();
        return;
      }
      try {
        const isEdit = Boolean(editingNoteId);
        await dataCore.saveNote({
          id: editingNoteId || undefined,
          createdAt: editingCreatedAt || undefined,
          title,
          category: catSel.value,
          body
        });
        editingNoteId = null;
        editingCreatedAt = null;
        audio.playCommandConfirmation();
        dataCore.recordEvent(isEdit ? `Updated note "${title}"` : `Created note "${title}"`, 'LOCAL');
        notesCache = await dataCore.getNotes();
        syncSideSummary();
        renderNotesTab();
      } catch {
        if (errEl) {
          errEl.textContent = 'Storage error: unable to save note.';
          errEl.hidden = false;
        }
        audio.playError();
      }
    });

    // 2. Search & Category Filter Bar
    const filterBar = document.createElement('div');
    filterBar.className = 'datacore-filter-bar';

    const searchIn = document.createElement('input');
    searchIn.type = 'text';
    searchIn.className = 'earth-search-input';
    searchIn.placeholder = 'Search notes by title or content…';
    searchIn.value = noteSearch;
    searchIn.setAttribute('aria-label', 'Search notes');

    const catStrip = document.createElement('div');
    catStrip.className = 'orbit-body-strip';
    for (const cat of ['All', ...NOTE_CATEGORIES]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'orbit-body-chip';
      b.textContent = cat;
      b.setAttribute('aria-selected', String(noteCategory === cat));
      b.addEventListener('click', () => {
        noteCategory = cat;
        renderNotesTab();
      });
      catStrip.appendChild(b);
    }

    filterBar.append(searchIn, catStrip);

    // 3. Notes List
    const listWrap = document.createElement('div');
    listWrap.className = 'notes-list';

    function renderNotesListOnly() {
      const q = noteSearch.trim().toLowerCase();
      const filtered = notesCache.filter((n) => {
        const catOk = noteCategory === 'All' || n.category === noteCategory;
        const qOk =
          !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
        return catOk && qOk;
      });

      if (notesCache.length === 0) {
        listWrap.innerHTML = `<p class="drawer-empty">No notes stored yet. Create your first note above.</p>`;
        return;
      }
      if (filtered.length === 0) {
        listWrap.innerHTML = `<p class="drawer-empty">No notes match the current filter.</p>`;
        return;
      }

      listWrap.replaceChildren(
        ...filtered.map((n) => {
          const item = document.createElement('article');
          item.className = 'note-item';

          const top = document.createElement('div');
          top.className = 'note-item-top';

          const meta = document.createElement('div');
          meta.className = 'note-item-meta';
          meta.innerHTML = `
            <span class="note-cat-tag">${escapeHtml(n.category)}</span>
            <span class="mono-label">${new Date(n.updatedAt).toLocaleString()}</span>
          `;

          const actions = document.createElement('div');
          actions.className = 'orbit-control-group';

          if (pendingDeleteNoteId === n.id) {
            const confirmDel = document.createElement('button');
            confirmDel.type = 'button';
            confirmDel.className = 'drawer-action-btn note-delete-confirm';
            confirmDel.textContent = 'Confirm Delete';
            confirmDel.addEventListener('click', async () => {
              await dataCore.deleteNote(n.id);
              pendingDeleteNoteId = null;
              if (editingNoteId === n.id) {
                editingNoteId = null;
                editingCreatedAt = null;
              }
              audio.playCommandExecution();
              dataCore.recordEvent(`Deleted note "${n.title}"`, 'LOCAL');
              notesCache = await dataCore.getNotes();
              syncSideSummary();
              renderNotesTab();
            });

            const cancelDel = document.createElement('button');
            cancelDel.type = 'button';
            cancelDel.className = 'drawer-action-btn';
            cancelDel.textContent = 'Cancel';
            cancelDel.addEventListener('click', () => {
              pendingDeleteNoteId = null;
              renderNotesListOnly();
            });

            actions.append(confirmDel, cancelDel);
          } else {
            const editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.className = 'drawer-action-btn';
            editBtn.textContent = 'Edit';
            editBtn.addEventListener('click', () => {
              editingNoteId = n.id;
              editingCreatedAt = n.createdAt;
              pendingDeleteNoteId = null;
              renderNotesTab();
            });

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'drawer-action-btn';
            delBtn.textContent = 'Delete';
            delBtn.addEventListener('click', () => {
              pendingDeleteNoteId = n.id;
              renderNotesListOnly();
            });

            actions.append(editBtn, delBtn);
          }

          top.append(meta, actions);

          const titleEl = document.createElement('h3');
          titleEl.className = 'note-item-title';
          titleEl.textContent = n.title;

          const bodyEl = document.createElement('p');
          bodyEl.className = 'note-item-body';
          bodyEl.textContent = n.body;

          item.append(top, titleEl, bodyEl);
          return item;
        })
      );
    }

    searchIn.addEventListener('input', (e) => {
      noteSearch = e.target.value;
      renderNotesListOnly();
    });

    renderNotesListOnly();
    wrap.append(form, filterBar, listWrap);
    tabContent.replaceChildren(wrap);
  }

  function renderLogsTab() {
    const wrap = document.createElement('div');
    wrap.className = 'datacore-panel-stack';

    const bar = document.createElement('div');
    bar.className = 'datacore-filter-bar';

    const searchIn = document.createElement('input');
    searchIn.type = 'text';
    searchIn.className = 'earth-search-input';
    searchIn.placeholder = 'Filter event logs…';
    searchIn.value = logSearch;
    searchIn.setAttribute('aria-label', 'Filter event logs');

    const controlsRow = document.createElement('div');
    controlsRow.className = 'orbit-toolbar';

    const kindStrip = document.createElement('div');
    kindStrip.className = 'orbit-body-strip';
    for (const k of ['ALL', 'LOCAL', 'LIVE', 'SIM']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'orbit-body-chip';
      b.textContent = k;
      b.setAttribute('aria-selected', String(logFilterKind === k));
      b.addEventListener('click', () => {
        logFilterKind = k;
        renderLogsTab();
      });
      kindStrip.appendChild(b);
    }

    const clearWrap = document.createElement('div');
    clearWrap.className = 'orbit-control-group';
    if (pendingClearLogs) {
      const yesBtn = document.createElement('button');
      yesBtn.type = 'button';
      yesBtn.className = 'drawer-action-btn note-delete-confirm';
      yesBtn.textContent = 'Confirm Clear';
      yesBtn.addEventListener('click', async () => {
        await dataCore.clearEvents();
        pendingClearLogs = false;
        eventsCache = await dataCore.getEvents();
        audio.playCommandExecution();
        syncSideSummary();
        renderLogsTab();
      });
      const noBtn = document.createElement('button');
      noBtn.type = 'button';
      noBtn.className = 'drawer-action-btn';
      noBtn.textContent = 'Cancel';
      noBtn.addEventListener('click', () => {
        pendingClearLogs = false;
        renderLogsTab();
      });
      clearWrap.append(yesBtn, noBtn);
    } else {
      const clrBtn = document.createElement('button');
      clrBtn.type = 'button';
      clrBtn.className = 'drawer-action-btn';
      clrBtn.textContent = 'Clear Logs';
      clrBtn.disabled = eventsCache.length === 0;
      clrBtn.addEventListener('click', () => {
        pendingClearLogs = true;
        renderLogsTab();
      });
      clearWrap.appendChild(clrBtn);
    }

    controlsRow.append(kindStrip, clearWrap);
    bar.append(searchIn, controlsRow);

    const list = document.createElement('ul');
    list.className = 'activity-list datacore-log-list';

    function renderListOnly() {
      const q = logSearch.trim().toLowerCase();
      const filtered = eventsCache.filter((ev) => {
        const kOk = logFilterKind === 'ALL' || ev.kind === logFilterKind;
        const qOk = !q || ev.message.toLowerCase().includes(q);
        return kOk && qOk;
      });

      if (filtered.length === 0) {
        list.innerHTML = `<li class="drawer-empty">No matching events recorded.</li>`;
        return;
      }

      list.replaceChildren(
        ...filtered.slice(0, 60).map((ev) => {
          const li = document.createElement('li');
          li.className = 'activity-item';
          li.innerHTML = `
            <span class="activity-time">${ev.timestamp}</span>
            <span class="activity-msg">${escapeHtml(ev.message)}</span>
          `;
          li.appendChild(createProvenanceTag(ev.kind || 'LOCAL'));
          return li;
        })
      );
    }

    searchIn.addEventListener('input', (e) => {
      logSearch = e.target.value;
      renderListOnly();
    });

    renderListOnly();
    wrap.append(bar, list);
    tabContent.replaceChildren(wrap);
  }

  function renderSettingsTab() {
    const p = preferences.get();
    const wrap = document.createElement('div');
    wrap.className = 'datacore-panel-stack';

    const list = document.createElement('div');
    list.className = 'kv-list';
    list.innerHTML = `
      <div class="kv-row">
        <span class="kv-key">Theme Accent</span>
        <span class="kv-val">${ACCENT_PRESETS[p.accent]?.label || p.accent}</span>
      </div>
      <div class="kv-row">
        <span class="kv-key">Clock Format</span>
        <span class="kv-val">${p.clockFormat === '24h' ? '24-Hour' : '12-Hour'}</span>
      </div>
      <div class="kv-row">
        <span class="kv-key">Desktop Navigation Rail</span>
        <span class="kv-val">${p.railCollapsed ? 'Compact' : 'Expanded'}</span>
      </div>
      <div class="kv-row">
        <span class="kv-key">Motion &amp; Transitions</span>
        <span class="kv-val">${p.reducedMotion ? 'Reduced' : 'Standard'}</span>
      </div>
      <div class="kv-row">
        <span class="kv-key">Harmonic Carrier</span>
        <span class="kv-val">${p.waveformPaused ? 'Paused' : 'Active'}</span>
      </div>
      <div class="kv-row">
        <span class="kv-key">System Audio</span>
        <span class="kv-val">${p.audioEnabled ? `Active (${Math.round(p.audioVolume * 100)}%)` : 'Muted'}</span>
      </div>
    `;

    const actions = document.createElement('div');
    actions.className = 'staged-actions';
    const openSettingsBtn = document.createElement('button');
    openSettingsBtn.type = 'button';
    openSettingsBtn.className = 'sweep-trigger';
    openSettingsBtn.textContent = 'Edit in Interface Settings';
    openSettingsBtn.addEventListener('click', () => ctx.onNavigate('settings'));
    actions.appendChild(openSettingsBtn);

    wrap.append(list, actions);
    tabContent.replaceChildren(wrap);
  }

  function renderSessionTab() {
    const usage = dataCore.getUsage();
    const wrap = document.createElement('div');
    wrap.className = 'datacore-panel-stack';

    const list = document.createElement('div');
    list.className = 'kv-list';
    list.innerHTML = `
      <div class="kv-row">
        <span class="kv-key">Current Session Duration</span>
        <span class="kv-val" data-field="tab-session">${formatDuration(Date.now() - ctx.sessionStartMs)}</span>
      </div>
      <div class="kv-row">
        <span class="kv-key">Total Module Visits</span>
        <span class="kv-val">${usage.totalOpens || 0}</span>
      </div>
      <div class="kv-row">
        <span class="kv-key">Stored Notes</span>
        <span class="kv-val">${notesCache.length}</span>
      </div>
      <div class="kv-row">
        <span class="kv-key">Persisted Events</span>
        <span class="kv-val">${eventsCache.length}</span>
      </div>
    `;

    const recentHead = document.createElement('div');
    recentHead.className = 'section-header';
    recentHead.innerHTML = `<span class="mono-label">Recently Visited Subsystems</span>`;

    const recentWrap = document.createElement('div');
    recentWrap.className = 'kv-list';
    const recent = usage.recentModules || [];
    if (recent.length === 0) {
      recentWrap.innerHTML = `<span class="mono-label">No module history recorded yet.</span>`;
    } else {
      recentWrap.replaceChildren(
        ...recent.map((m) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'kv-row recent-mod-btn';
          btn.innerHTML = `<span class="kv-key">${m.name}</span><span class="kv-val">${m.time}</span>`;
          btn.addEventListener('click', () => ctx.onNavigate(m.id));
          return btn;
        })
      );
    }

    wrap.append(list, recentHead, recentWrap);
    tabContent.replaceChildren(wrap);
  }

  // =========================================================================
  // Initial Async Load & Live Subscriptions
  // =========================================================================
  async function loadAll() {
    const [notes, events] = await Promise.all([dataCore.getNotes(), dataCore.getEvents()]);
    notesCache = notes;
    eventsCache = events;
    syncSideSummary();
    renderTabContent();
  }

  const sessionTimer = setInterval(() => {
    const dur = formatDuration(Date.now() - ctx.sessionStartMs);
    const sideEl = vaultList.querySelector('[data-field="side-session"]');
    const tabEl = tabContent.querySelector('[data-field="tab-session"]');
    if (sideEl) sideEl.textContent = dur;
    if (tabEl) tabEl.textContent = dur;
  }, 1000);

  const unsubEvents = bus.on('datacore:events-changed', async () => {
    eventsCache = await dataCore.getEvents();
    syncSideSummary();
    if (activeTab === 'logs') renderLogsTab();
  });

  const unsubPrefs = bus.on('preferences:changed', () => {
    if (activeTab === 'settings') renderSettingsTab();
  });

  loadAll();

  return () => {
    clearInterval(sessionTimer);
    unsubEvents();
    unsubPrefs();
  };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
