/**
 * AttendanceView - daily check-in form with inline validation,
 * duplicate feedback, current status panel, and recent records.
 */

import { qs } from '../utils/dom.js';
import { notify } from '../utils/notifications.js';
import { dateKey, formatDateKey, formatTime, sortByNewest } from '../utils/validators.js';
import { miniItem } from './components.js';

export class AttendanceView {
  constructor({ vm, root }) {
    this.vm = vm;
    this.root = root;
    this.form = null;
    this.fields = {};
    this.errors = {};
    this.badge = null;
    this.meta = null;
    this.recent = null;
    this.recentEmpty = null;
    this.unsubscribe = null;
  }

  mount() {
    this.form = qs('#attendance-form', this.root);
    this.nameInput = qs('#att-name', this.root);
    this.statusInput = qs('#att-status', this.root);

    this.fields = {
      technicianName: qs('#att-name-field', this.root),
      status: qs('#att-status-field', this.root),
    };
    this.errors = {
      technicianName: qs('#att-name-error', this.root),
      status: qs('#att-status-error', this.root),
    };

    this.badge = qs('#att-today-badge', this.root);
    this.meta = qs('#att-today-meta', this.root);
    this.recent = qs('#att-recent', this.root);
    this.recentEmpty = qs('#att-recent-empty', this.root);

    this.form.addEventListener('submit', (event) => this.#onSubmit(event));
    this.nameInput.addEventListener('input', () => this.#clearError('technicianName'));
    this.statusInput.addEventListener('change', () => this.#clearError('status'));

    this.unsubscribe = this.vm.subscribe(() => this.render());
    this.render();
    this.onShow();
  }

  onShow() {
    if (!this.nameInput.value) {
      this.nameInput.value = this.vm.state.session?.technicianName ?? '';
    }
    if (!this.statusInput.value && this.vm.state.prefs.defaultStatus) {
      this.statusInput.value = this.vm.state.prefs.defaultStatus;
    }
  }

  render() {
    const stats = this.vm.stats;
    const myToday = stats.myToday;

    if (this.badge) {
      this.badge.textContent = myToday ? myToday.status : 'Not checked in';
      this.badge.dataset.status = myToday ? myToday.status : 'none';
    }

    if (this.meta) {
      this.meta.textContent = myToday
        ? `Submitted at ${formatTime(myToday.timestamp)} on ${formatDateKey(myToday.date)}.`
        : `No attendance submitted for ${formatDateKey(dateKey())}.`;
    }

    const recentRecords = sortByNewest(this.vm.state.attendance).slice(0, 5);
    if (this.recent && this.recentEmpty) {
      const fragment = document.createDocumentFragment();
      recentRecords.forEach((record) => fragment.append(miniItem(record)));
      this.recent.replaceChildren(fragment);
      this.recent.hidden = recentRecords.length === 0;
      this.recentEmpty.hidden = recentRecords.length > 0;
    }
  }

  #onSubmit(event) {
    event.preventDefault();
    this.#clearAllErrors();

    const result = this.vm.submitAttendance({
      technicianName: this.nameInput.value,
      status: this.statusInput.value,
    });

    if (!result.ok) {
      if (result.errors.technicianName) this.#setError('technicianName', result.errors.technicianName);
      if (result.errors.status) this.#setError('status', result.errors.status);
      if (result.message) notify(result.message, 'warning');

      const invalid = this.form.querySelector('.field--invalid input, .field--invalid select');
      invalid?.focus();
      return;
    }

    // Keep the technician name for convenience, reset the status selection.
    this.statusInput.value = this.vm.state.prefs.defaultStatus ?? '';
  }

  #setError(field, message) {
    const fieldNode = this.fields[field];
    const errorNode = this.errors[field];
    if (!fieldNode || !errorNode) return;

    fieldNode.classList.add('field--invalid');
    errorNode.textContent = message;
    errorNode.hidden = false;
    fieldNode.querySelector('input, select')?.setAttribute('aria-invalid', 'true');
  }

  #clearError(field) {
    const fieldNode = this.fields[field];
    const errorNode = this.errors[field];
    if (!fieldNode || !errorNode) return;

    fieldNode.classList.remove('field--invalid');
    errorNode.textContent = '';
    errorNode.hidden = true;
    fieldNode.querySelector('input, select')?.removeAttribute('aria-invalid');
  }

  #clearAllErrors() {
    this.#clearError('technicianName');
    this.#clearError('status');
  }
}
