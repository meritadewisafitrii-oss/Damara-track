/**
 * DashboardView - live clock, dynamic statistics, recent activity feed,
 * and the attendance breakdown for the current day.
 */

import { el, qs } from '../utils/dom.js';
import { formatDateKey, formatDateLong, formatTime } from '../utils/validators.js';
import { feedItem } from './components.js';

function greetingFor(date) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export class DashboardView {
  constructor({ vm, root }) {
    this.vm = vm;
    this.root = root;
    this.nodes = {};
    this.clockTimer = null;
    this.unsubscribe = null;
  }

  mount() {
    this.nodes = {
      greeting: qs('#dash-greeting', this.root),
      name: qs('#dash-name', this.root),
      date: qs('#dash-date', this.root),
      clock: qs('#dash-clock', this.root),
      statusBadge: qs('#dash-status-badge', this.root),
      statusNote: qs('#dash-status-note', this.root),
      statAttendance: qs('#stat-attendance', this.root),
      statAttendanceHint: qs('#stat-attendance-hint', this.root),
      statWorklogs: qs('#stat-worklogs', this.root),
      statWorklogsHint: qs('#stat-worklogs-hint', this.root),
      statPresent: qs('#stat-present', this.root),
      statToday: qs('#stat-today', this.root),
      recent: qs('#dash-recent', this.root),
      empty: qs('#dash-empty', this.root),
      breakdown: qs('#dash-breakdown', this.root),
      breakdownEmpty: qs('#dash-breakdown-empty', this.root),
      todayPill: qs('#dash-today-pill', this.root),
    };

    this.unsubscribe = this.vm.subscribe(() => this.render());
    this.#startClock();
    this.render();
  }

  #startClock() {
    const tick = () => {
      const now = new Date();
      if (this.nodes.date) this.nodes.date.textContent = formatDateLong(now);
      if (this.nodes.clock) this.nodes.clock.textContent = formatTime(now, true);
      if (this.nodes.greeting) this.nodes.greeting.textContent = greetingFor(now);
    };

    tick();
    this.clockTimer = window.setInterval(tick, 1000);
  }

  render() {
    const state = this.vm.state;
    const stats = this.vm.stats;

    if (this.nodes.name) {
      this.nodes.name.textContent = state.session?.technicianName ?? 'Technician';
    }

    const myToday = stats.myToday;
    if (this.nodes.statusBadge) {
      this.nodes.statusBadge.textContent = myToday ? myToday.status : 'Not checked in';
      this.nodes.statusBadge.dataset.status = myToday ? myToday.status : 'none';
    }
    if (this.nodes.statusNote) {
      this.nodes.statusNote.textContent = myToday
        ? `Checked in at ${formatTime(myToday.timestamp)} on ${formatDateKey(myToday.date)}.`
        : 'Submit your attendance to start the day.';
    }

    if (this.nodes.statAttendance) this.nodes.statAttendance.textContent = String(stats.totalAttendance);
    if (this.nodes.statAttendanceHint) {
      this.nodes.statAttendanceHint.textContent =
        stats.totalAttendance === 1 ? '1 record stored' : `${stats.totalAttendance} records stored`;
    }
    if (this.nodes.statWorklogs) this.nodes.statWorklogs.textContent = String(stats.totalWorkLogs);
    if (this.nodes.statWorklogsHint) {
      this.nodes.statWorklogsHint.textContent =
        stats.logsThisWeek === 1 ? '1 added this week' : `${stats.logsThisWeek} added this week`;
    }
    if (this.nodes.statPresent) this.nodes.statPresent.textContent = String(stats.presentCount);
    if (this.nodes.statToday) this.nodes.statToday.textContent = String(stats.todayCount);
    if (this.nodes.todayPill) {
      this.nodes.todayPill.textContent = `${stats.todayCount} today`;
    }

    this.#renderRecent(stats.recentWorkLogs);
    this.#renderBreakdown(stats);
  }

  #renderRecent(records) {
    if (!this.nodes.recent || !this.nodes.empty) return;

    const fragment = document.createDocumentFragment();
    records.forEach((record) => fragment.append(feedItem(record)));

    this.nodes.recent.replaceChildren(fragment);
    this.nodes.recent.hidden = records.length === 0;
    this.nodes.empty.hidden = records.length > 0;
  }

  #renderBreakdown(stats) {
    if (!this.nodes.breakdown || !this.nodes.breakdownEmpty) return;

    const rows = stats.breakdown.map(({ status, count }) => {
      const percentage = stats.todayCount > 0 ? Math.round((count / stats.todayCount) * 100) : 0;

      const bar = el('span', { class: 'breakdown__bar', dataset: { status } });
      bar.style.width = `${percentage}%`;

      return el('li', { class: 'breakdown__row' }, [
        el('span', { class: 'breakdown__label', text: status }),
        el('span', { class: 'breakdown__value', text: String(count) }),
        el('span', { class: 'breakdown__track', 'aria-hidden': 'true' }, [bar]),
      ]);
    });

    this.nodes.breakdown.replaceChildren(...rows);
    this.nodes.breakdown.hidden = stats.todayCount === 0;
    this.nodes.breakdownEmpty.hidden = stats.todayCount > 0;
  }
}
