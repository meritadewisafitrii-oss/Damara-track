/**
 * Toast notification manager (View layer).
 * Uses textContent only, so notification text can never inject markup.
 */

import { el, icon, qs } from './dom.js';

const MAX_VISIBLE = 3;
const DEFAULT_DURATION = 4500;
const ICON_BY_TYPE = { success: 'check', error: 'alert', warning: 'alert', info: 'clock' };
const LABEL_BY_TYPE = { success: 'Success', error: 'Error', warning: 'Warning', info: 'Information' };

/**
 * @param {string} message
 * @param {'success'|'warning'|'error'|'info'} [type]
 * @param {{ duration?: number }} [options]
 * @returns {() => void} dismiss function
 */
export function notify(message, type = 'success', { duration = DEFAULT_DURATION } = {}) {
  const region = qs('#toast-region');
  if (!region) return () => {};

  const safeType = Object.hasOwn(ICON_BY_TYPE, type) ? type : 'info';

  const toast = el('div', { class: `toast toast--${safeType}`, role: safeType === 'error' ? 'alert' : 'status' }, [
    el('span', { class: 'toast__icon', 'aria-hidden': 'true' }, [icon(ICON_BY_TYPE[safeType])]),
    el('div', { class: 'toast__body' }, [
      el('p', { class: 'toast__title', text: LABEL_BY_TYPE[safeType] }),
      el('p', { class: 'toast__message', text: String(message) }),
    ]),
    el('button', { type: 'button', class: 'toast__close', 'aria-label': 'Dismiss notification' }, [icon('x')]),
  ]);

  const dismiss = () => {
    if (!toast.isConnected || toast.classList.contains('toast--leaving')) return;
    toast.classList.add('toast--leaving');
    window.setTimeout(() => toast.remove(), 200);
  };

  toast.querySelector('.toast__close').addEventListener('click', dismiss);
  region.append(toast);

  while (region.children.length > MAX_VISIBLE) {
    region.firstElementChild?.remove();
  }

  if (duration > 0) window.setTimeout(dismiss, duration);
  return dismiss;
}

export function clearNotifications() {
  qs('#toast-region')?.replaceChildren();
}
