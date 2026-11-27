/**
 * Promise-based confirmation dialog.
 * Keeps focus inside the dialog while it is open and restores focus on close.
 */

import { qs } from './dom.js';

let resolveCurrent = null;
let lastFocused = null;
let initialized = false;

function closeDialog(value) {
  const modal = qs('#confirm-modal');
  if (!resolveCurrent || !modal) return;

  const resolve = resolveCurrent;
  resolveCurrent = null;
  modal.hidden = true;
  document.body.classList.remove('no-scroll');

  if (lastFocused instanceof HTMLElement && lastFocused.isConnected) {
    lastFocused.focus({ preventScroll: true });
  }
  lastFocused = null;
  resolve(value);
}

function trapFocus(event, container) {
  const focusable = Array.from(
    container.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
  ).filter((node) => !node.hasAttribute('disabled'));

  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function initConfirmDialog() {
  if (initialized) return;
  initialized = true;

  const modal = qs('#confirm-modal');
  if (!modal) return;

  qs('#confirm-ok', modal)?.addEventListener('click', () => closeDialog(true));
  qs('#confirm-cancel', modal)?.addEventListener('click', () => closeDialog(false));

  modal.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.hasAttribute('data-modal-dismiss')) {
      closeDialog(false);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (modal.hidden) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeDialog(false);
    } else if (event.key === 'Tab') {
      trapFocus(event, modal);
    }
  });
}

/**
 * @param {{ title: string, message: string, confirmLabel?: string, cancelLabel?: string, tone?: 'danger'|'primary' }} options
 * @returns {Promise<boolean>}
 */
export function confirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
}) {
  const modal = qs('#confirm-modal');
  if (!modal) return Promise.resolve(false);

  if (resolveCurrent) closeDialog(false);

  const titleNode = qs('#confirm-title', modal);
  const messageNode = qs('#confirm-message', modal);
  const okButton = qs('#confirm-ok', modal);
  const cancelButton = qs('#confirm-cancel', modal);

  titleNode.textContent = title;
  messageNode.textContent = message;
  okButton.textContent = confirmLabel;
  okButton.className = `btn ${tone === 'primary' ? 'btn--primary' : 'btn--danger'}`;
  cancelButton.textContent = cancelLabel;

  lastFocused = document.activeElement;
  modal.hidden = false;
  document.body.classList.add('no-scroll');

  window.requestAnimationFrame(() => cancelButton.focus());

  return new Promise((resolve) => {
    resolveCurrent = resolve;
  });
}
