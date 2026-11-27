/**
 * HistoryView - searchable, filterable history of work logs and attendance.
 * Reads exclusively from ViewModel state (which is hydrated from LocalStorage).
 */

import { qsa, qs, debounce } from '../utils/dom.js';
import { confirmDialog } from '../utils/modal.js';
import { attendanceCard, logCard } from './components.js';

export class HistoryView {
  constructor({ vm, root }) {
    this.vm = vm;
    this.root = root;
    this.activeTab = 'worklogs';
    this.list = null;
    this.empty = null;
    this.emptyTitle = null;
    this.emptyText = null;
    this.count = null;
    this.clearAll = null;
    this.tabButtons = [];
    this.unsubscribe = null;
  }

  mount() {
    this.list = qs('#history-list', this.root);
    this.empty = qs('#history-empty', this.root);
    this.emptyTitle = qs('#history-empty-title', this.root);
    this.emptyText = qs('#history-empty-text', this.root);
    this.count = qs('#history-count', this.root);
    this.clearAll = qs('#history-clear-all', this.root);
    this.panel = qs('#history-panel', this.root);

    this.searchInput = qs('#history-search', this.root);
    this.statusInput = qs('#history-status', this.root);
    this.dateInput = qs('#history-date', this.root);
    this.resetButton = qs('#history-reset', this.root);

    this.tabButtons = qsa('[data-tab]', this.root);
    this.tabButtons.forEach((button) => {
      button.addEventListener('click', () => this.#setTab(button.dataset.tab));
    });

    const debouncedSearch = debounce((value) => this.vm.setFilter('search', value), 180);
    this.searchInput.addEventListener('input', () => debouncedSearch(this.searchInput.value));
    this.statusInput.addEventListener('change', () => this.vm.setFilter('status', this.statusInput.value));
    this.dateInput.addEventListener('change', () => this.vm.setFilter('date', this.dateInput.value));

    this.resetButton.addEventListener('click', () => this.#resetFilters());
    this.clearAll.addEventListener('click', () => this.#clearActive());

    this.unsubscribe = this.vm.subscribe(() => this.render());
    this.render();
  }

  render() {
    const state = this.vm.state;
    const isWorkLogs = this.activeTab === 'worklogs';
    const records = isWorkLogs ? this.vm.filteredWorkLogs : this.vm.filteredAttendance;

    this.tabButtons.forEach((button) => {
      button.setAttribute('aria-selected', String(button.dataset.tab === this.activeTab));
    });

    if (this.panel) {
      this.panel.setAttribute(
        'aria-labelledby',
        isWorkLogs ? 'history-tab-worklogs' : 'history-tab-attendance'
      );
    }

    if (this.count) {
      this.count.textContent = `${records.length} ${records.length === 1 ? 'record' : 'records'}`;
    }

    if (this.list && this.empty) {
      const fragment = document.createDocumentFragment();
      records.forEach((record) => {
        fragment.append(isWorkLogs ? logCard(record) : attendanceCard(record));
      });

      this.list.replaceChildren(fragment);
      this.list.hidden = records.length === 0;
      this.empty.hidden = records.length > 0;
    }

    const hasFilters = this.#hasActiveFilters();
    if (this.emptyTitle && this.emptyText) {
      if (hasFilters) {
        this.emptyTitle.textContent = 'No matching records';
        this.emptyText.textContent = 'Try a different technician name, status, or date.';
      } else if (isWorkLogs) {
        this.emptyTitle.textContent = 'No work logs yet';
        this.emptyText.textContent = 'Submitted work activities will be listed here, newest first.';
      } else {
        this.emptyTitle.textContent = 'No attendance records yet';
        this.emptyText.textContent = 'Attendance submissions will be listed here, newest first.';
      }
    }

    if (this.clearAll) {
      const total = isWorkLogs ? state.workLogs.length : state.attendance.length;
      this.clearAll.disabled = total === 0;
      const label = this.clearAll.querySelector('span');
      if (label) label.textContent = isWorkLogs ? 'Clear work logs' : 'Clear attendance';
    }
  }

  #setTab(tab) {
    if (tab !== 'worklogs' && tab !== 'attendance') return;
    if (tab === this.activeTab) return;
    this.activeTab = tab;
    this.render();
  }

  #hasActiveFilters() {
    const { search, status, date } = this.vm.state.filters;
    return search.trim() !== '' || status !== 'all' || date !== '';
  }

  #resetFilters() {
    this.searchInput.value = '';
    this.statusInput.value = 'all';
    this.dateInput.value = '';
    this.vm.setFilters({ search: '', status: 'all', date: '' });
  }

  async #clearActive() {
    const isWorkLogs = this.activeTab === 'worklogs';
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
