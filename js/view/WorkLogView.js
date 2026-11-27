/**
 * WorkLogView - work activity form plus the reactive live feed.
 * The feed is driven entirely by ViewModel state, so new records appear
 * without a page reload and without a full re-render of the document.
 */

import { qs } from '../utils/dom.js';
import { JOB_DESC_MAX_LENGTH, sortByNewest } from '../utils/validators.js';
import { feedItem } from './components.js';

export class WorkLogView {
  constructor({ vm, root }) {
    this.vm = vm;
    this.root = root;
    this.form = null;
    this.fields = {};
    this.errors = {};
    this.counter = null;
    this.feed = null;
    this.feedEmpty = null;
    this.feedCount = null;
    this.unsubscribe = null;
  }

  mount() {
    this.form = qs('#worklog-form', this.root);
    this.nameInput = qs('#wl-name', this.root);
    this.statusInput = qs('#wl-status', this.root);
    this.descInput = qs('#wl-desc', this.root);
    this.counter = qs('#wl-counter', this.root);

    this.fields = {
      technicianName: qs('#wl-name-field', this.root),
      status: qs('#wl-status-field', this.root),
      jobDesc: qs('#wl-desc-field', this.root),
    };
    this.errors = {
      technicianName: qs('#wl-name-error', this.root),
      status: qs('#wl-status-error', this.root),
      jobDesc: qs('#wl-desc-error', this.root),
    };

    this.feed = qs('#wl-feed', this.root);
    this.feedEmpty = qs('#wl-feed-empty', this.root);
    this.feedCount = qs('#wl-feed-count', this.root);

    this.form.addEventListener('submit', (event) => this.#onSubmit(event));
    this.nameInput.addEventListener('input', () => this.#clearError('technicianName'));
    this.statusInput.addEventListener('change', () => this.#clearError('status'));
    this.descInput.addEventListener('input', () => {
      this.#clearError('jobDesc');
      this.#updateCounter();
    });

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
    const records = sortByNewest(this.vm.state.workLogs);
    const latest = records.slice(0, 5);

    if (this.feed && this.feedEmpty) {
      const fragment = document.createDocumentFragment();
      latest.forEach((record) => fragment.append(feedItem(record)));
      this.feed.replaceChildren(fragment);
      this.feed.hidden = latest.length === 0;
      this.feedEmpty.hidden = latest.length > 0;
    }

    if (this.feedCount) {
      this.feedCount.textContent = `${records.length} ${records.length === 1 ? 'log' : 'logs'}`;
    }

    this.#updateCounter();
  }

  #updateCounter() {
    if (!this.counter || !this.descInput) return;
    const length = this.descInput.value.length;
    this.counter.textContent = `${length} / ${JOB_DESC_MAX_LENGTH}`;
    this.counter.classList.toggle('counter--warn', length > JOB_DESC_MAX_LENGTH - 20);
  }

  #onSubmit(event) {
    event.preventDefault();
    this.#clearAllErrors();

    const result = this.vm.submitWorkLog({
      technicianName: this.nameInput.value,
      status: this.statusInput.value,
      jobDesc: this.descInput.value,
    });

    if (!result.ok) {
      if (result.errors.technicianName) this.#setError('technicianName', result.errors.technicianName);
      if (result.errors.status) this.#setError('status', result.errors.status);
      if (result.errors.jobDesc) this.#setError('jobDesc', result.errors.jobDesc);

      const invalid = this.form.querySelector('.field--invalid input, .field--invalid select, .field--invalid textarea');
      invalid?.focus();
      return;
    }

    this.descInput.value = '';
    this.statusInput.value = this.vm.state.prefs.defaultStatus ?? '';
    this.#updateCounter();
    this.descInput.focus({ preventScroll: true });
  }

  #setError(field, message) {
    const fieldNode = this.fields[field];
    const errorNode = this.errors[field];
    if (!fieldNode || !errorNode) return;

    fieldNode.classList.add('field--invalid');
    errorNode.textContent = message;
    errorNode.hidden = false;
    fieldNode.querySelector('input, select, textarea')?.setAttribute('aria-invalid', 'true');
  }

  #clearError(field) {
    const fieldNode = this.fields[field];
    const errorNode = this.errors[field];
    if (!fieldNode || !errorNode) return;

    fieldNode.classList.remove('field--invalid');
    errorNode.textContent = '';
    errorNode.hidden = true;
    fieldNode.querySelector('input, select, textarea')?.removeAttribute('aria-invalid');
  }

  #clearAllErrors() {
    this.#clearError('technicianName');
    this.#clearError('status');
    this.#clearError('jobDesc');
  }
}
