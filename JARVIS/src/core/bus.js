/**
 * Central EventBus built on native EventTarget for decoupled module communication.
 */
class EventBus extends EventTarget {
  /**
   * Emit a typed event with optional detail payload.
   * @param {string} type
   * @param {Record<string, unknown>} [detail]
   */
  emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  /**
   * Subscribe to an event type and return an unsubscribe function.
   * @param {string} type
   * @param {(detail: Record<string, unknown>) => void} handler
   * @returns {() => void}
   */
  on(type, handler) {
    const listener = (event) => handler(event.detail);
    this.addEventListener(type, listener);
    return () => this.removeEventListener(type, listener);
  }
}

export const bus = new EventBus();
