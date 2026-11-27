/**
 * Reusable presentational fragments shared by the views.
 * All dynamic text is inserted with textContent through the el() helper.
 */

import { el, icon, initials } from '../utils/dom.js';
import { dateKey, formatDateKey, formatRelative, formatTime } from '../utils/validators.js';

export function statusBadge(status) {
  return el('span', { class: 'badge', dataset: { status }, text: status });
}

export function avatar(name, className = 'feed__avatar') {
  return el('span', { class: className, 'aria-hidden': 'true', text: initials(name) });
}

export function feedItem(log) {
  return el('li', { class: 'feed__item' }, [
    avatar(log.technicianName),
    el('div', { class: 'feed__body' }, [
      el('div', { class: 'feed__head' }, [
        el('span', { class: 'feed__name', text: log.technicianName }),
        statusBadge(log.status),
      ]),
      el('p', { class: 'feed__desc', text: log.jobDesc }),
      el('p', { class: 'feed__meta', text: formatRelative(log.timestamp) }),
    ]),
  ]);
}

export function logCard(log) {
  return el('li', { class: 'log-card' }, [
    el('div', { class: 'log-card__head' }, [
      el('span', { class: 'log-card__name' }, [
        avatar(log.technicianName),
        el('span', { text: log.technicianName }),
      ]),
      statusBadge(log.status),
    ]),
    el('p', { class: 'log-card__desc', text: log.jobDesc }),
    el('p', { class: 'log-card__meta' }, [
      el('span', { class: 'log-card__meta-item' }, [
        icon('calendar', 'icon--sm'),
        formatDateKey(dateKey(new Date(log.timestamp))),
      ]),
      el('span', { class: 'log-card__meta-item' }, [icon('clock', 'icon--sm'), formatTime(log.timestamp)]),
      el('span', { class: 'log-card__meta-item', text: formatRelative(log.timestamp) }),
    ]),
  ]);
}

export function attendanceCard(record) {
  return el('li', { class: 'log-card' }, [
    el('div', { class: 'log-card__head' }, [
      el('span', { class: 'log-card__name' }, [
        avatar(record.technicianName),
        el('span', { text: record.technicianName }),
      ]),
      statusBadge(record.status),
    ]),
    el('p', { class: 'log-card__meta' }, [
      el('span', { class: 'log-card__meta-item' }, [
        icon('calendar', 'icon--sm'),
        formatDateKey(record.date),
      ]),
      el('span', { class: 'log-card__meta-item' }, [icon('clock', 'icon--sm'), formatTime(record.timestamp)]),
      el('span', { class: 'log-card__meta-item', text: formatRelative(record.timestamp) }),
    ]),
  ]);
}

export function miniItem(record) {
  return el('li', { class: 'mini-list__item' }, [
    el('div', { class: 'mini-list__main' }, [
      el('span', { class: 'mini-list__name', text: record.technicianName }),
      el('span', {
        class: 'mini-list__meta',
        text: `${formatDateKey(record.date)} \u00b7 ${formatTime(record.timestamp)}`,
      }),
    ]),
    statusBadge(record.status),
  ]);
}
