import { bus } from '../core/bus.js';
import { notifications } from '../core/notifications.js';
import { KEYBOARD_SHORTCUTS, createProvenanceTag } from '../core/provenance.js';

/**
 * Mount the Notification Centre drawer and Keyboard Shortcuts overlay.
 * @returns {{
 *   toggleNotifications: (force?: boolean) => void,
 *   toggleShortcuts: (force?: boolean) => void,
 *   closeAll: () => boolean,
 *   isAnyOpen: () => boolean
 * }}
 */
export function mountOverlays() {
  // 1. Notification Centre Drawer
  const notifBackdrop = document.createElement('div');
  notifBackdrop.className = 'overlay-backdrop';
  notifBackdrop.hidden = true;

  const notifDrawer = document.createElement('aside');
  notifDrawer.className = 'notif-drawer';
  notifDrawer.setAttribute('aria-label', 'Notification Centre');
  notifDrawer.hidden = true;

  const notifHead = document.createElement('div');
  notifHead.className = 'drawer-header';
  notifHead.innerHTML = `
    <div class="drawer-title-group">
      <span class="mono-label">Notification Centre</span>
      <span class="drawer-count mono-value" data-role="notif-count">0</span>
    </div>
  `;

  const notifActions = document.createElement('div');
  notifActions.className = 'drawer-actions';

  const markReadBtn = document.createElement('button');
  markReadBtn.type = 'button';
  markReadBtn.className = 'drawer-action-btn';
  markReadBtn.textContent = 'Mark Read';
  markReadBtn.addEventListener('click', () => notifications.markAllRead());

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'drawer-action-btn';
  clearBtn.textContent = 'Clear All';
  clearBtn.addEventListener('click', () => notifications.clearAll());

  const closeNotifBtn = document.createElement('button');
  closeNotifBtn.type = 'button';
  closeNotifBtn.className = 'drawer-close-btn';
  closeNotifBtn.setAttribute('aria-label', 'Close Notification Centre');
  closeNotifBtn.textContent = '×';
  closeNotifBtn.addEventListener('click', () => toggleNotifications(false));

  notifActions.append(markReadBtn, clearBtn, closeNotifBtn);
  notifHead.appendChild(notifActions);

  const notifBody = document.createElement('div');
  notifBody.className = 'drawer-body';

  notifDrawer.append(notifHead, notifBody);

  // 2. Keyboard Shortcuts Modal
  const shortcutsModal = document.createElement('section');
  shortcutsModal.className = 'shortcuts-modal';
  shortcutsModal.setAttribute('role', 'dialog');
  shortcutsModal.setAttribute('aria-modal', 'true');
  shortcutsModal.setAttribute('aria-label', 'Keyboard Shortcuts');
  shortcutsModal.hidden = true;

  const scHead = document.createElement('div');
  scHead.className = 'drawer-header';
  scHead.innerHTML = `<span class="mono-label">Keyboard Shortcuts</span>`;
  const scClose = document.createElement('button');
  scClose.type = 'button';
  scClose.className = 'drawer-close-btn';
  scClose.setAttribute('aria-label', 'Close Keyboard Shortcuts');
  scClose.textContent = '×';
  scClose.addEventListener('click', () => toggleShortcuts(false));
  scHead.appendChild(scClose);

  const scList = document.createElement('ul');
  scList.className = 'shortcuts-list';
  for (const item of KEYBOARD_SHORTCUTS) {
    const li = document.createElement('li');
    li.className = 'shortcut-row';
    li.innerHTML = `
      <kbd class="shortcut-kbd">${item.keys}</kbd>
      <span class="shortcut-desc">${item.action}</span>
    `;
    scList.appendChild(li);
  }
  shortcutsModal.append(scHead, scList);

  document.body.append(notifBackdrop, notifDrawer, shortcutsModal);

  function renderNotifications() {
    const items = notifications.getAll();
    const countEl = notifHead.querySelector('[data-role="notif-count"]');
    if (countEl) countEl.textContent = String(items.length);

    clearBtn.disabled = items.length === 0;
    markReadBtn.disabled = notifications.unreadCount() === 0;

    if (items.length === 0) {
      notifBody.innerHTML = `<p class="drawer-empty">No active notifications.</p>`;
      return;
    }

    const list = document.createElement('ul');
    list.className = 'notif-list';

    for (const item of items) {
      const li = document.createElement('li');
      li.className = 'notif-item';
      li.dataset.read = String(item.read);

      const topRow = document.createElement('div');
      topRow.className = 'notif-item-top';

      const meta = document.createElement('div');
      meta.className = 'notif-item-meta';
      meta.appendChild(createProvenanceTag(item.kind));
      const time = document.createElement('span');
      time.className = 'notif-time';
      time.textContent = item.timestamp;
      meta.appendChild(time);

      const dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.className = 'notif-dismiss-btn';
      dismiss.setAttribute('aria-label', `Dismiss ${item.title}`);
      dismiss.textContent = '×';
      dismiss.addEventListener('click', () => notifications.dismiss(item.id));

      topRow.append(meta, dismiss);

      const title = document.createElement('div');
      title.className = 'notif-item-title';
      title.textContent = item.title;

      const msg = document.createElement('p');
      msg.className = 'notif-item-msg';
      msg.textContent = item.message;

      li.append(topRow, title, msg);
      list.appendChild(li);
    }

    notifBody.replaceChildren(list);
  }

  function syncBackdrop() {
    const open = !notifDrawer.hidden || !shortcutsModal.hidden;
    notifBackdrop.hidden = !open;
  }

  function toggleNotifications(force) {
    const next = typeof force === 'boolean' ? force : notifDrawer.hidden;
    if (next) {
      shortcutsModal.hidden = true;
      renderNotifications();
    }
    notifDrawer.hidden = !next;
    syncBackdrop();
    bus.emit('overlay:notifications', { open: next });
  }

  function toggleShortcuts(force) {
    const next = typeof force === 'boolean' ? force : shortcutsModal.hidden;
    if (next) {
      notifDrawer.hidden = true;
    }
    shortcutsModal.hidden = !next;
    syncBackdrop();
  }

  function closeAll() {
    const wasOpen = !notifDrawer.hidden || !shortcutsModal.hidden;
    notifDrawer.hidden = true;
    shortcutsModal.hidden = true;
    syncBackdrop();
    if (wasOpen) {
      bus.emit('overlay:notifications', { open: false });
    }
    return wasOpen;
  }

  notifBackdrop.addEventListener('click', closeAll);
  bus.on('notifications:changed', () => {
    if (!notifDrawer.hidden) renderNotifications();
  });

  renderNotifications();

  return {
    toggleNotifications,
    toggleShortcuts,
    closeAll,
    isAnyOpen: () => !notifDrawer.hidden || !shortcutsModal.hidden
  };
}
