import { audio } from './audio.js';
import { bus } from './bus.js';
import { formatTime } from './telemetry.js';
import { preferences } from './preferences.js';

/**
 * @typedef {Object} NotificationItem
 * @property {string} id
 * @property {string} title
 * @property {string} message
 * @property {'LIVE' | 'SIM' | 'LOCAL'} kind
 * @property {string} timestamp
 * @property {boolean} read
 */

const MAX_NOTIFICATIONS = 25;

class NotificationCentre {
  constructor() {
    let seq = 1;
    this.nextId = () => `ntf-${Date.now()}-${seq++}`;
    const clock24 = preferences.get().clockFormat === '24h';
    const nowStr = formatTime(new Date(), clock24);

    /** @type {NotificationItem[]} */
    this.items = [
      {
        id: this.nextId(),
        title: 'Command Shell Ready',
        message: 'Phase 3 navigation, preferences, and keyboard bindings active.',
        kind: 'LOCAL',
        timestamp: nowStr,
        read: false
      },
      {
        id: this.nextId(),
        title: 'Browser Telemetry Verified',
        message: 'Client hardware, viewport, and link sensors are reporting live.',
        kind: 'LIVE',
        timestamp: nowStr,
        read: true
      }
    ];
  }

  /** @returns {NotificationItem[]} */
  getAll() {
    return this.items;
  }

  /** @returns {number} */
  unreadCount() {
    return this.items.filter((n) => !n.read).length;
  }

  /**
   * Push a new notification.
   * @param {{ title: string, message: string, kind?: 'LIVE' | 'SIM' | 'LOCAL' }} input
   */
  push({ title, message, kind = 'LOCAL' }) {
    const clock24 = preferences.get().clockFormat === '24h';
    const item = {
      id: this.nextId(),
      title,
      message,
      kind,
      timestamp: formatTime(new Date(), clock24),
      read: false
    };
    this.items = [item, ...this.items].slice(0, MAX_NOTIFICATIONS);
    audio.playNotification();
    this._emit();
  }

  /** @param {string} id */
  dismiss(id) {
    this.items = this.items.filter((n) => n.id !== id);
    this._emit();
  }

  markAllRead() {
    let changed = false;
    this.items = this.items.map((n) => {
      if (!n.read) {
        changed = true;
        return { ...n, read: true };
      }
      return n;
    });
    if (changed) this._emit();
  }

  clearAll() {
    if (this.items.length === 0) return;
    this.items = [];
    this._emit();
  }

  _emit() {
    bus.emit('notifications:changed', {
      items: this.items,
      unread: this.unreadCount()
    });
  }
}

export const notifications = new NotificationCentre();
