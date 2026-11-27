/**
 * StorageModel - the single gateway to LocalStorage.
 *
 * Responsibilities:
 * - JSON serialization and safe parsing.
 * - Quarantine corrupted values instead of crashing.
 * - Translate quota errors into a dedicated exception type.
 * - Notify subscribers about writes made by other browser tabs.
 *
 * The model never touches the DOM.
 */

export const STORAGE_KEYS = Object.freeze({
  session: 'dmt.session',
  workLogs: 'dmt.worklogs',
  attendance: 'dmt.attendance',
  theme: 'dmt.theme',
  prefs: 'dmt.prefs',
});

export class StorageQuotaError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'StorageQuotaError';
    this.cause = cause;
  }
}

export class StorageModel {
  #available = null;
  #corruptHandler;
  #listeners = new Set();
  #boundStorageEvent;

  /**
   * @param {{ onCorrupt?: (info: { key: string, error: Error, raw: string|null }) => void }} [options]
   */
  constructor({ onCorrupt = null } = {}) {
    this.#corruptHandler = typeof onCorrupt === 'function' ? onCorrupt : null;
    this.#boundStorageEvent = (event) => this.#handleStorageEvent(event);
    window.addEventListener('storage', this.#boundStorageEvent);
  }

  get available() {
    return this.#checkAvailability();
  }

  #checkAvailability() {
    if (this.#available !== null) return this.#available;

    try {
      const probeKey = '__dmt_probe__';
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
      this.#available = true;
    } catch {
      this.#available = false;
    }
    return this.#available;
  }

  /**
   * Read and parse a JSON value.
   * Corrupted JSON is quarantined under "<key>.corrupt" and the fallback is returned.
   */
  read(key, fallback = null) {
    if (!this.#checkAvailability()) return fallback;

    let raw = null;
    try {
      raw = window.localStorage.getItem(key);
    } catch (error) {
      this.#reportCorruption(key, error, null);
      return fallback;
    }

    if (raw === null) return fallback;

    try {
      return JSON.parse(raw);
    } catch (error) {
      this.#reportCorruption(key, error, raw);
      return fallback;
    }
  }

  /**
   * Serialize and persist a value.
   * @throws {StorageQuotaError} when the browser rejects the write because storage is full.
   */
  write(key, value) {
    if (!this.#checkAvailability()) {
      throw new StorageQuotaError('LocalStorage is not available in this browser.');
    }

    const serialized = JSON.stringify(value);
    try {
      window.localStorage.setItem(key, serialized);
      return true;
    } catch (error) {
      if (this.#isQuotaError(error)) {
        throw new StorageQuotaError('LocalStorage quota exceeded. Existing records were kept.', error);
      }
      throw error;
    }
  }

  remove(key) {
    if (!this.#checkAvailability()) return;
    try {
      window.localStorage.removeItem(key);
    } catch (error) {
      if (this.#isQuotaError(error)) {
        throw new StorageQuotaError('LocalStorage could not remove the requested key.', error);
      }
      throw error;
    }
  }

  /**
   * Subscribe to changes made by other tabs/windows.
   * @param {(change: { key: string, newValue: string|null }) => void} listener
   * @returns {() => void} unsubscribe
   */
  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  destroy() {
    window.removeEventListener('storage', this.#boundStorageEvent);
    this.#listeners.clear();
  }

  #handleStorageEvent(event) {
    if (!event.key || !event.key.startsWith('dmt.')) return;

    for (const listener of this.#listeners) {
      try {
        listener({ key: event.key, newValue: event.newValue });
      } catch (error) {
        // A faulty subscriber must not break cross-tab synchronisation.
        console.error('[StorageModel] subscriber failed', error);
      }
    }
  }

  #isQuotaError(error) {
    if (!error) return false;
    return (
      error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      error.code === 22 ||
      error.code === 1014
    );
  }

  #reportCorruption(key, error, raw) {
    const quarantineKey = `${key}.corrupt`;

    // Keep a copy of the unreadable payload so data is not silently destroyed.
    if (raw !== null) {
      try {
        window.localStorage.setItem(quarantineKey, raw);
      } catch {
        // Quarantine is best-effort only.
      }
    }

    if (this.#corruptHandler) {
      this.#corruptHandler({ key, error, raw });
    } else {
      console.warn(`[StorageModel] Corrupted value for "${key}"`, error);
    }
  }
}
