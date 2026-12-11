import { bus } from './bus.js';
import { formatTime } from './telemetry.js';
import { preferences } from './preferences.js';

const DB_NAME = 'jarvis-data-core';
const DB_VERSION = 1;
const NOTES_FALLBACK_KEY = 'jarvis.notes.fallback.v1';
const EVENTS_FALLBACK_KEY = 'jarvis.events.fallback.v1';
const USAGE_KEY = 'jarvis.usage.v1';
const MAX_PERSISTED_EVENTS = 300;

export const NOTE_CATEGORIES = ['General', 'Operations', 'Astronomy', 'System', 'Personal'];

/**
 * Open IndexedDB connection or return null if unavailable.
 * @returns {Promise<IDBDatabase | null>}
 */
function openDB() {
  if (!('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('notes')) {
          db.createObjectStore('notes', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('events')) {
          db.createObjectStore('events', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLocalJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

class DataCoreStore {
  constructor() {
    this.dbPromise = openDB();
    this.usage = readLocalJson(USAGE_KEY, {
      totalOpens: 0,
      recentModules: []
    });
  }

  // =========================================================================
  // Notes CRUD (IndexedDB primary, localStorage fallback)
  // =========================================================================

  /** @returns {Promise<Array<{ id: string, title: string, category: string, body: string, createdAt: string, updatedAt: string }>>} */
  async getNotes() {
    const db = await this.dbPromise;
    if (!db) {
      return readLocalJson(NOTES_FALLBACK_KEY, []);
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('notes', 'readonly');
        const req = tx.objectStore('notes').getAll();
        req.onsuccess = () => {
          const list = Array.isArray(req.result) ? req.result : [];
          list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
          resolve(list);
        };
        req.onerror = () => resolve(readLocalJson(NOTES_FALLBACK_KEY, []));
      } catch {
        resolve(readLocalJson(NOTES_FALLBACK_KEY, []));
      }
    });
  }

  /**
   * Create or update a note.
   * @param {{ id?: string, title: string, category: string, body: string, createdAt?: string }} input
   */
  async saveNote(input) {
    const nowIso = new Date().toISOString();
    const note = {
      id: input.id || `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: input.title.trim(),
      category: NOTE_CATEGORIES.includes(input.category) ? input.category : 'General',
      body: input.body.trim(),
      createdAt: input.createdAt || nowIso,
      updatedAt: nowIso
    };

    const db = await this.dbPromise;
    if (!db) {
      const list = readLocalJson(NOTES_FALLBACK_KEY, []).filter((n) => n.id !== note.id);
      list.unshift(note);
      writeLocalJson(NOTES_FALLBACK_KEY, list);
      bus.emit('datacore:notes-changed', { note });
      return note;
    }

    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction('notes', 'readwrite');
        tx.objectStore('notes').put(note);
        tx.oncomplete = () => {
          bus.emit('datacore:notes-changed', { note });
          resolve(note);
        };
        tx.onerror = () => reject(tx.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  /** @param {string} id */
  async deleteNote(id) {
    const db = await this.dbPromise;
    if (!db) {
      const list = readLocalJson(NOTES_FALLBACK_KEY, []).filter((n) => n.id !== id);
      writeLocalJson(NOTES_FALLBACK_KEY, list);
      bus.emit('datacore:notes-changed', { deletedId: id });
      return;
    }

    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction('notes', 'readwrite');
        tx.objectStore('notes').delete(id);
        tx.oncomplete = () => {
          bus.emit('datacore:notes-changed', { deletedId: id });
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  // =========================================================================
  // Persistent Event Logs (IndexedDB primary, localStorage fallback)
  // =========================================================================

  /** @returns {Promise<Array<{ id: string, timestamp: string, iso: string, message: string, kind: 'LIVE' | 'SIM' | 'LOCAL' }>>} */
  async getEvents() {
    const db = await this.dbPromise;
    if (!db) {
      return readLocalJson(EVENTS_FALLBACK_KEY, []);
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('events', 'readonly');
        const req = tx.objectStore('events').getAll();
        req.onsuccess = () => {
          const list = Array.isArray(req.result) ? req.result : [];
          list.sort((a, b) => (b.iso || '').localeCompare(a.iso || ''));
          resolve(list);
        };
        req.onerror = () => resolve(readLocalJson(EVENTS_FALLBACK_KEY, []));
      } catch {
        resolve(readLocalJson(EVENTS_FALLBACK_KEY, []));
      }
    });
  }

  /**
   * Persist an application event.
   * @param {string} message
   * @param {'LIVE' | 'SIM' | 'LOCAL'} [kind]
   */
  async recordEvent(message, kind = 'LOCAL') {
    const now = new Date();
    const use24 = preferences.get().clockFormat === '24h';
    const entry = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: formatTime(now, use24),
      iso: now.toISOString(),
      message,
      kind
    };

    const db = await this.dbPromise;
    if (!db) {
      const list = [entry, ...readLocalJson(EVENTS_FALLBACK_KEY, [])].slice(0, MAX_PERSISTED_EVENTS);
      writeLocalJson(EVENTS_FALLBACK_KEY, list);
      bus.emit('datacore:events-changed', { entry });
      return entry;
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction('events', 'readwrite');
        tx.objectStore('events').put(entry);
        tx.oncomplete = () => {
          bus.emit('datacore:events-changed', { entry });
          resolve(entry);
        };
        tx.onerror = () => resolve(entry);
      } catch {
        resolve(entry);
      }
    });
  }

  async clearEvents() {
    const db = await this.dbPromise;
    if (!db) {
      writeLocalJson(EVENTS_FALLBACK_KEY, []);
      bus.emit('datacore:events-changed', { cleared: true });
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('events', 'readwrite');
        tx.objectStore('events').clear();
        tx.oncomplete = () => {
          bus.emit('datacore:events-changed', { cleared: true });
          resolve();
        };
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  // =========================================================================
  // Session & Usage Tracking
  // =========================================================================

  /** @param {string} moduleId @param {string} moduleName */
  recordModuleVisit(moduleId, moduleName) {
    const now = new Date();
    const use24 = preferences.get().clockFormat === '24h';
    this.usage.totalOpens = (this.usage.totalOpens || 0) + 1;
    const filtered = (this.usage.recentModules || []).filter((m) => m.id !== moduleId);
    this.usage.recentModules = [
      { id: moduleId, name: moduleName, time: formatTime(now, use24) },
      ...filtered
    ].slice(0, 7);
    writeLocalJson(USAGE_KEY, this.usage);
    bus.emit('datacore:usage-changed', { usage: this.usage });
  }

  getUsage() {
    return this.usage;
  }

  /** Export notes, event logs, preferences, and usage stats as a JSON object. */
  async exportBundle() {
    const [notes, events] = await Promise.all([this.getNotes(), this.getEvents()]);
    return {
      exportedAt: new Date().toISOString(),
      application: 'J.A.R.V.I.S. Personal Command Centre',
      preferences: preferences.get(),
      usage: this.usage,
      notes,
      events
    };
  }
}

export const dataCore = new DataCoreStore();
