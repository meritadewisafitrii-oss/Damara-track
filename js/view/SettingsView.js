/**
 * SettingsView - theme, default status, session details, storage health,
 * JSON export, and destructive data operations (with confirmation).
 */

import { qsa, qs } from '../utils/dom.js';
import { confirmDialog } from '../utils/modal.js';
import { notify } from '../utils/notifications.js';
import { dateKey, formatDateTime } from '../utils/validators.js';

export class SettingsView {
  constructor({ vm, root }) {
    this.vm = vm;
    this.root = root;
    this.themeInputs = [];
    this.unsubscribe = null;
  }

  mount() {
    this.themeInputs = qsa('input[name="theme"]', this.root);
    this.defaultStatusInput = qs('#pref-default-status', this.root);
    this.userNode = qs('#settings-user', this.root);
    this.sinceNode = qs('#settings-since', this.root);
    this.storageState = qs('#settings-storage-state', this.root);
    this.storageDetail = qs('#settings-storage-detail', this.root);
    this.clearWorkLogsBtn = qs('#clear-worklogs-btn', this.root);
    this.clearAttendanceBtn = qs('#clear-attendance-btn', this.root);
    this.exportBtn = qs('#export-btn', this.root);
    this.resetDemoBtn = qs('#reset-demo-btn', this.root);

    this.themeInputs.forEach((input) => {
      input.addEventListener('change', () => {
        if (input.checked) this.vm.setTheme(input.value);
      });
    });

    this.defaultStatusInput.addEventListener('change', () => {
      this.vm.setDefaultStatus(this.defaultStatusInput.value);
    });

    this.exportBtn.addEventListener('click', () => this.#exportJson());
    this.resetDemoBtn.addEventListener('click', () => this.#resetDemo());
    this.clearWorkLogsBtn.addEventListener('click', () => this.#clearCollection('workLogs'));
    this.clearAttendanceBtn.addEventListener('click', () => this.#clearCollection('attendance'));

    qs('#settings-logout', this.root).addEventListener('click', () => this.vm.logout());

    this.unsubscribe = this.vm.subscribe(() => this.render());
    this.render();
  }

  render() {
    const state = this.vm.state;

    this.themeInputs.forEach((input) => {
      input.checked = input.value === state.theme;
    });

    this.defaultStatusInput.value = state.prefs.defaultStatus ?? '';

    if (this.userNode) {
      this.userNode.textContent = state.session?.technicianName ?? 'No active technician';
    }
    if (this.sinceNode) {
      this.sinceNode.textContent = state.session
        ? `Signed in ${formatDateTime(state.session.loggedInAt)}`
        : 'Sign in to start a new session.';
    }

    this.#renderStorageState(state.storage);

    if (this.clearWorkLogsBtn) {
      const label = this.clearWorkLogsBtn.querySelector('span');
      if (label) label.textContent = `Clear work logs (${state.workLogs.length})`;
      this.clearWorkLogsBtn.disabled = state.workLogs.length === 0;
    }

    if (this.clearAttendanceBtn) {
      const label = this.clearAttendanceBtn.querySelector('span');
      if (label) label.textContent = `Clear attendance (${state.attendance.length})`;
      this.clearAttendanceBtn.disabled = state.attendance.length === 0;
    }
  }

  #renderStorageState(storage) {
    if (!this.storageState || !this.storageDetail) return;

    if (!storage.available) {
      this.storageState.textContent = 'Unavailable';
      this.storageState.dataset.tone = 'error';
      this.storageDetail.textContent =
        'LocalStorage is blocked in this browser. Records are kept in memory only and will be lost on refresh.';
      return;
    }

    if (storage.quotaBlocked) {
      this.storageState.textContent = 'Quota exceeded';
      this.storageState.dataset.tone = 'warn';
      this.storageDetail.textContent =
        'The last change could not be persisted. Existing records were preserved; free browser storage and try again.';
      return;
    }

    if (storage.corrupted.length > 0) {
      this.storageState.textContent = 'Recovered with warnings';
      this.storageState.dataset.tone = 'warn';
      this.storageDetail.textContent =
        'Corrupted values were isolated under ".corrupt" keys and safe defaults were loaded. No data was deleted automatically.';
      return;
    }

    this.storageState.textContent = 'Available';
    this.storageState.dataset.tone = 'ok';
    this.storageDetail.textContent =
      'Session, attendance, work logs, theme, and preferences are saved in this browser.';
  }

  #exportJson() {
    const json = this.vm.exportData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `damara-backup-${dateKey()}.json`;
    document.body.append(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Backup exported as a JSON file.', 'success');
  }

  async #resetDemo() {
    const confirmed = await confirmDialog({
      title: 'Restore demo dataset?',
      message:
        'Current work logs and attendance records will be replaced by the sample dataset. Preferences and your session are kept.',
      confirmLabel: 'Restore demo',
      tone: 'primary',
    });

    if (!confirmed) return;
    this.vm.resetDemoData();
  }

  async #clearCollection(collection) {
    const isWorkLogs = collection === 'workLogs';
    const records = isWorkLogs ? this.vm.state.workLogs : this.vm.state.attendance;
    const noun = isWorkLogs ? 'work log' : 'attendance';

    if (records.length === 0) return;

    const confirmed = await confirmDialog({
      title: `Delete all ${noun} records?`,
      message: `This will permanently remove ${records.length} ${noun} record(s) from LocalStorage. This action cannot be undone.`,
      confirmLabel: 'Delete all',
      tone: 'danger',
    });

    if (!confirmed) return;

    if (isWorkLogs) {
      this.vm.clearWorkLogs();
    } else {
      this.vm.clearAttendance();
    }
  }
}
