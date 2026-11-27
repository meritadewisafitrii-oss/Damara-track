/**
 * AppViewModel - the single source of truth for the application.
 *
 * - Owns application state (session, collections, theme, preferences, filters).
 * - Exposes a Proxy-based observable state: every top-level assignment emits a
 *   "statechange" CustomEvent. Views subscribe and re-render themselves.
 * - Never touches the DOM. User feedback is emitted as a "notify" event that the
 *   composition root (app.js) forwards to the toast renderer.
 */

import { AttendanceModel, findDuplicateAttendance, normalizeName } from '../model/AttendanceModel.js';
import { StorageModel, STORAGE_KEYS, StorageQuotaError } from '../model/StorageModel.js';
import { WorkLogModel, createId } from '../model/WorkLogModel.js';
import {
  DEMO_PASSWORD,
  STATUSES,
  dateKey,
  sortByNewest,
  validateAttendance,
  validateLogin,
  validateWorkLog,
} from '../utils/validators.js';

const DEFAULT_PREFS = Object.freeze({ defaultStatus: '', seeded: false });

const KEY_LABELS = Object.freeze({
  [STORAGE_KEYS.session]: 'Session',
  [STORAGE_KEYS.workLogs]: 'Work log',
  [STORAGE_KEYS.attendance]: 'Attendance',
  [STORAGE_KEYS.theme]: 'Theme',
  [STORAGE_KEYS.prefs]: 'Preferences',
});

/** Build demo records relative to "now" so date filters remain meaningful. */
function buildDemoRecords() {
  const at = (dayOffset, hour, minute) => {
    const date = new Date();
    date.setDate(date.getDate() - dayOffset);
    date.setHours(hour, minute, 0, 0);
    return date;
  };

  const workLogSeeds = [
    ['Dimas Pratama', 'Present', 'Routine maintenance of the BTS power system at Site DR-014.', at(0, 8, 15)],
    ['Rina Kartika', 'Permission', 'Requested permission for a university examination.', at(0, 7, 40)],
    ['Bayu Santoso', 'Sick', 'Reported sick leave and submitted a medical certificate.', at(1, 9, 5)],
    ['Dimas Pratama', 'Present', 'Replaced a faulty rectifier module and verified the output voltage.', at(1, 13, 20)],
    ['Rina Kartika', 'Present', 'Fiber optic splicing and OTDR measurement at the client site.', at(2, 10, 45)],
  ];

  const attendanceSeeds = [
    ['Dimas Pratama', 'Present', at(1, 8, 0)],
    ['Rina Kartika', 'Present', at(1, 7, 30)],
    ['Bayu Santoso', 'Sick', at(2, 8, 10)],
    ['Dimas Pratama', 'Present', at(2, 8, 5)],
    ['Rina Kartika', 'Permission', at(3, 9, 0)],
  ];

  const workLogs = workLogSeeds.map(([technicianName, status, jobDesc, date]) =>
    new WorkLogModel({
      id: createId('demo'),
      technicianName,
      status,
      jobDesc,
      timestamp: date.toISOString(),
    })
  );

  const attendance = attendanceSeeds.map(([technicianName, status, date]) =>
    new AttendanceModel({
      id: createId('demo'),
      technicianName,
      status,
      date: dateKey(date),
      timestamp: date.toISOString(),
    })
  );

  return { workLogs, attendance };
}

export class AppViewModel extends EventTarget {
  #state;
  #storage;
  #syncTimer = null;

  /**
   * @param {{ storage?: StorageModel }} [options]
   */
  constructor({ storage } = {}) {
    super();

    this.#storage =
      storage ??
      new StorageModel({
        onCorrupt: (info) => this.#handleCorrupt(info),
      });

    this.#state = {
      session: null,
      workLogs: [],
      attendance: [],
      theme: 'light',
      prefs: { ...DEFAULT_PREFS },
      filters: { search: '', status: 'all', date: '' },
      storage: { available: true, corrupted: [], quotaBlocked: false },
    };

    this.state = new Proxy(this.#state, {
      set: (target, property, value) => {
        if (Object.is(target[property], value)) return true;
        target[property] = value;
        this.#emit('statechange');
        return true;
      },
    });
  }

  /* ------------------------------------------------------------------ */
  /* Lifecycle                                                           */
  /* ------------------------------------------------------------------ */

  init() {
    const state = this.#state;

    state.theme = this.#readTheme();
    state.session = this.#readSession();
    state.workLogs = this.#readWorkLogs();
    state.attendance = this.#readAttendance();
    state.prefs = this.#readPrefs();
    state.storage.available = this.#storage.available;

    this.#seedDemoData();
    this.#storage.subscribe((change) => this.#handleExternalChange(change));

    this.#emit('statechange');

    if (!this.#storage.available) {
      this.#notify(
        'LocalStorage is unavailable in this browser. Records will be kept in memory only.',
        'warning'
      );
    }
  }

  /**
   * Subscribe to observable state changes.
   * @param {(state: object) => void} listener
   * @returns {() => void} unsubscribe
   */
  subscribe(listener) {
    const handler = () => listener(this.state);
    this.addEventListener('statechange', handler);
    return () => this.removeEventListener('statechange', handler);
  }

  /* ------------------------------------------------------------------ */
  /* Authentication simulation                                           */
  /* ------------------------------------------------------------------ */

  login({ technicianName, password } = {}) {
    const result = validateLogin({ technicianName, password });
    if (!result.valid) return { ok: false, errors: result.errors };

    if (result.values.password !== DEMO_PASSWORD) {
      return {
        ok: false,
        errors: { password: `Incorrect password. Use the demo password "${DEMO_PASSWORD}".` },
      };
    }

    const session = {
      technicianName: result.values.technicianName,
      loggedInAt: new Date().toISOString(),
    };

    this.#persist(STORAGE_KEYS.session, session, 'Session');
    this.state.session = session;
    this.#notify(`Welcome back, ${session.technicianName}.`, 'success');

    return { ok: true, session };
  }

  logout() {
    const name = this.state.session?.technicianName ?? '';
    this.state.session = null;

    try {
      this.#storage.remove(STORAGE_KEYS.session);
    } catch (error) {
      this.#notify(`The stored session could not be cleared: ${error.message}`, 'warning');
    }

    this.#notify(name ? `Signed out ${name}.` : 'Signed out.', 'info');
  }

  /* ------------------------------------------------------------------ */
  /* Attendance                                                          */
  /* ------------------------------------------------------------------ */

  submitAttendance({ technicianName, status } = {}) {
    const result = validateAttendance({ technicianName, status });
    if (!result.valid) return { ok: false, errors: result.errors };

    const date = dateKey();
    const duplicate = findDuplicateAttendance(this.state.attendance, result.values.technicianName, date);

    if (duplicate) {
      return {
        ok: false,
        errors: {},
        message: `${duplicate.technicianName} already has an attendance record for today (${duplicate.status}).`,
      };
    }

    const record = AttendanceModel.create({
      technicianName: result.values.technicianName,
      status: result.values.status,
    });

    this.state.attendance = [...this.state.attendance, record];
    const persisted = this.#persist(STORAGE_KEYS.attendance, this.state.attendance, 'Attendance');

    this.#notify(
      persisted
        ? `Attendance recorded as ${record.status}.`
        : `Attendance for ${record.technicianName} is kept in memory only because storage failed.`,
      persisted ? 'success' : 'warning'
    );

    return { ok: true, record };
  }

  /* ------------------------------------------------------------------ */
  /* Work logs                                                           */
  /* ------------------------------------------------------------------ */

  submitWorkLog({ technicianName, status, jobDesc } = {}) {
    const result = validateWorkLog({ technicianName, status, jobDesc });
    if (!result.valid) return { ok: false, errors: result.errors };

    const record = WorkLogModel.create(result.values);
    this.state.workLogs = [...this.state.workLogs, record];
    const persisted = this.#persist(STORAGE_KEYS.workLogs, this.state.workLogs, 'Work log');

    this.#notify(
      persisted
        ? 'Work activity submitted successfully.'
        : 'Work activity is kept in memory only because storage failed.',
      persisted ? 'success' : 'warning'
    );

    return { ok: true, record };
  }

  /* ------------------------------------------------------------------ */
  /* Preferences                                                         */
  /* ------------------------------------------------------------------ */

  setTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    if (next === this.state.theme) return;

    this.state.theme = next;
    this.#persist(STORAGE_KEYS.theme, next, 'Theme');
  }

  setDefaultStatus(status) {
    const next = status === '' || STATUSES.includes(status) ? status : '';
    if (next === this.state.prefs.defaultStatus) return;

    this.state.prefs = { ...this.state.prefs, defaultStatus: next };
    this.#persist(STORAGE_KEYS.prefs, this.state.prefs, 'Preferences');
  }

  setFilters(partial) {
    const next = { ...this.state.filters };
    let changed = false;

    if (typeof partial.search === 'string' && partial.search !== next.search) {
      next.search = partial.search;
      changed = true;
    }
    if (typeof partial.status === 'string' && partial.status !== next.status) {
      next.status = partial.status === 'all' || STATUSES.includes(partial.status) ? partial.status : 'all';
      changed = true;
    }
    if (typeof partial.date === 'string' && partial.date !== next.date) {
      next.date = partial.date;
      changed = true;
    }

    if (changed) this.state.filters = next;
  }

  setFilter(name, value) {
    this.setFilters({ [name]: value });
  }

  /* ------------------------------------------------------------------ */
  /* Data management                                                     */
  /* ------------------------------------------------------------------ */

  clearWorkLogs() {
    this.state.workLogs = [];
    const persisted = this.#persist(STORAGE_KEYS.workLogs, [], 'Work log');
    this.#notify(
      persisted ? 'All work log records were deleted.' : 'Work logs were cleared in memory only.',
      persisted ? 'success' : 'warning'
    );
  }

  clearAttendance() {
    this.state.attendance = [];
    const persisted = this.#persist(STORAGE_KEYS.attendance, [], 'Attendance');
    this.#notify(
      persisted ? 'All attendance records were deleted.' : 'Attendance was cleared in memory only.',
      persisted ? 'success' : 'warning'
    );
  }

  resetDemoData() {
    const demo = buildDemoRecords();

    this.state.workLogs = demo.workLogs;
    this.state.attendance = demo.attendance;
    this.state.prefs = { ...this.state.prefs, seeded: true };

    const logsSaved = this.#persist(STORAGE_KEYS.workLogs, demo.workLogs, 'Work log');
    const attendanceSaved = this.#persist(STORAGE_KEYS.attendance, demo.attendance, 'Attendance');
    this.#persist(STORAGE_KEYS.prefs, this.state.prefs, 'Preferences');

    if (logsSaved && attendanceSaved) {
      this.#notify('Demo dataset restored.', 'success');
    }
  }

  exportData() {
    return JSON.stringify(
      {
        app: 'Damara Mobile Tracker',
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        session: this.state.session,
        theme: this.state.theme,
        preferences: this.state.prefs,
        workLogs: this.state.workLogs.map((record) => record.toJSON()),
        attendance: this.state.attendance.map((record) => record.toJSON()),
      },
      null,
      2
    );
  }

  /* ------------------------------------------------------------------ */
  /* Derived state (computed, never hardcoded)                           */
  /* ------------------------------------------------------------------ */

  get stats() {
    const { workLogs, attendance, session } = this.state;
    const today = dateKey();
    const todayRecords = attendance.filter((record) => record.date === today);
    const myName = session ? normalizeName(session.technicianName) : '';
    const myToday = myName
      ? todayRecords.find((record) => normalizeName(record.technicianName) === myName) ?? null
      : null;

    const breakdown = STATUSES.map((status) => ({
      status,
      count: todayRecords.filter((record) => record.status === status).length,
    }));

    const weekAgo = Date.now() - 6 * 86400000;

    return {
      totalAttendance: attendance.length,
      totalWorkLogs: workLogs.length,
      presentCount: attendance.filter((record) => record.status === 'Present').length,
      todayCount: todayRecords.length,
      myToday,
      breakdown,
      recentWorkLogs: sortByNewest(workLogs).slice(0, 5),
      logsThisWeek: workLogs.filter((record) => Date.parse(record.timestamp) >= weekAgo).length,
    };
  }

  get filteredWorkLogs() {
    const { search, status, date } = this.state.filters;
    const term = search.trim().toLowerCase();

    return sortByNewest(
      this.state.workLogs.filter((log) => {
        if (term && !log.technicianName.toLowerCase().includes(term)) return false;
        if (status !== 'all' && log.status !== status) return false;
        if (date && dateKey(new Date(log.timestamp)) !== date) return false;
        return true;
      })
    );
  }

  get filteredAttendance() {
    const { search, status, date } = this.state.filters;
    const term = search.trim().toLowerCase();

    return sortByNewest(
      this.state.attendance.filter((record) => {
        if (term && !record.technicianName.toLowerCase().includes(term)) return false;
        if (status !== 'all' && record.status !== status) return false;
        if (date && record.date !== date) return false;
        return true;
      })
    );
  }

  /* ------------------------------------------------------------------ */
  /* Persistence and recovery                                            */
  /* ------------------------------------------------------------------ */

  #readTheme() {
    const stored = this.#storage.read(STORAGE_KEYS.theme, null);
    if (stored === 'dark' || stored === 'light') return stored;

    const prefersDark = globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    return prefersDark ? 'dark' : 'light';
  }

  #readSession() {
    const raw = this.#storage.read(STORAGE_KEYS.session, null);
    if (!raw || typeof raw !== 'object') return null;

    const name = typeof raw.technicianName === 'string' ? raw.technicianName.trim() : '';
    if (!name) return null;

    return {
      technicianName: name,
      loggedInAt:
        typeof raw.loggedInAt === 'string' && !Number.isNaN(Date.parse(raw.loggedInAt))
          ? raw.loggedInAt
          : new Date().toISOString(),
    };
  }

  #readPrefs() {
    const raw = this.#storage.read(STORAGE_KEYS.prefs, {});
    const prefs = { ...DEFAULT_PREFS };

    if (raw && typeof raw === 'object') {
      if (raw.defaultStatus === '' || STATUSES.includes(raw.defaultStatus)) {
        prefs.defaultStatus = raw.defaultStatus;
      }
      if (typeof raw.seeded === 'boolean') prefs.seeded = raw.seeded;
    }
    return prefs;
  }

  #readWorkLogs() {
    const raw = this.#storage.read(STORAGE_KEYS.workLogs, []);

    if (!Array.isArray(raw)) {
      this.#notify('Stored work logs had an unexpected format. A safe empty list was used.', 'error');
      return [];
    }

    const records = raw.map(WorkLogModel.fromJSON).filter(Boolean);
    const skipped = raw.length - records.length;

    if (skipped > 0) {
      this.#notify(`${skipped} invalid work log record(s) were skipped while loading.`, 'warning');
    }
    return records;
  }

  #readAttendance() {
    const raw = this.#storage.read(STORAGE_KEYS.attendance, []);

    if (!Array.isArray(raw)) {
      this.#notify('Stored attendance had an unexpected format. A safe empty list was used.', 'error');
      return [];
    }

    const records = raw.map(AttendanceModel.fromJSON).filter(Boolean);
    const skipped = raw.length - records.length;

    if (skipped > 0) {
      this.#notify(`${skipped} invalid attendance record(s) were skipped while loading.`, 'warning');
    }
    return records;
  }

  #persist(key, value, label) {
    try {
      this.#storage.write(key, value);
      this.#state.storage.quotaBlocked = false;
      return true;
    } catch (error) {
      if (error instanceof StorageQuotaError) {
        this.#state.storage.quotaBlocked = true;
        this.#emit('statechange');
        this.#notify(
          `${label} could not be written to LocalStorage (quota exceeded). Your change is kept in memory only.`,
          'warning'
        );
      } else {
        this.#emit('statechange');
        this.#notify(`${label} could not be saved: ${error.message}`, 'error');
      }
      return false;
    }
  }

  #handleCorrupt({ key, error }) {
    const label = KEY_LABELS[key] ?? 'Application';

    if (!this.#state.storage.corrupted.includes(key)) {
      this.#state.storage.corrupted = [...this.#state.storage.corrupted, key];
    }

    this.#notify(
      `${label} data in LocalStorage was corrupted and could not be parsed. A backup copy was kept and safe defaults were loaded.`,
      'error'
    );

    console.warn(`[AppViewModel] Corrupted storage key "${key}"`, error);
  }

  #seedDemoData() {
    if (this.#state.prefs.seeded) return;

    // Never overwrite real user data that predates the seeding flag.
    if (this.#state.workLogs.length > 0 || this.#state.attendance.length > 0) {
      this.#state.prefs = { ...this.#state.prefs, seeded: true };
      this.#persist(STORAGE_KEYS.prefs, this.#state.prefs, 'Preferences');
      return;
    }

    const demo = buildDemoRecords();
    this.#state.workLogs = demo.workLogs;
    this.#state.attendance = demo.attendance;
    this.#state.prefs = { ...this.#state.prefs, seeded: true };

    this.#persist(STORAGE_KEYS.workLogs, demo.workLogs, 'Work log');
    this.#persist(STORAGE_KEYS.attendance, demo.attendance, 'Attendance');
    this.#persist(STORAGE_KEYS.prefs, this.#state.prefs, 'Preferences');
  }

  #handleExternalChange({ key }) {
    if (key === STORAGE_KEYS.theme) {
      const theme = this.#readTheme();
      if (theme !== this.#state.theme) {
        this.#state.theme = theme;
        this.#emit('statechange');
      }
      return;
    }

    if (key === STORAGE_KEYS.session) {
      this.#state.session = this.#readSession();
      this.#emit('statechange');
      this.#notify('The session was updated in another browser tab.', 'info');
      return;
    }

    if (
      key === STORAGE_KEYS.workLogs ||
      key === STORAGE_KEYS.attendance ||
      key === STORAGE_KEYS.prefs
    ) {
      // Debounce bursts of storage events into one consistent refresh.
      window.clearTimeout(this.#syncTimer);
      this.#syncTimer = window.setTimeout(() => {
        this.#syncTimer = null;
        this.#state.workLogs = this.#readWorkLogs();
        this.#state.attendance = this.#readAttendance();
        this.#state.prefs = this.#readPrefs();
        this.#emit('statechange');
        this.#notify('Data was refreshed from another browser tab.', 'info');
      }, 250);
    }
  }

  #emit(type) {
    this.dispatchEvent(new CustomEvent(type));
  }

  #notify(message, type = 'success') {
    this.dispatchEvent(new CustomEvent('notify', { detail: { message, type } }));
  }
}
