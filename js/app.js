/**
 * Composition root.
 * Wires the ViewModel to the Views, owns hash routing and theme application,
 * and forwards ViewModel notifications to the toast renderer.
 */

import { AppViewModel } from './viewmodel/AppViewModel.js';
import { initConfirmDialog } from './utils/modal.js';
import { notify } from './utils/notifications.js';
import { initials, qs, qsa } from './utils/dom.js';

import { AttendanceView } from './view/AttendanceView.js';
import { DashboardView } from './view/DashboardView.js';
import { HistoryView } from './view/HistoryView.js';
import { LoginView } from './view/LoginView.js';
import { SettingsView } from './view/SettingsView.js';
import { WorkLogView } from './view/WorkLogView.js';

const ROUTES = Object.freeze({
  dashboard: 'Dashboard',
  attendance: 'Attendance',
  worklogs: 'Work Logs',
  history: 'History',
  settings: 'Settings',
});
const DEFAULT_ROUTE = 'dashboard';
const APP_NAME = 'Damara Mobile Tracker';

const vm = new AppViewModel();

const appEl = qs('#app');
const loginEl = qs('#login-screen');
const mainEl = qs('#main');
const pageTitle = qs('#page-title');
const themeToggle = qs('#theme-toggle');
const userName = qs('#user-name');
const userInitials = qs('#user-initials');

const loginView = new LoginView({ vm, root: loginEl });
const views = {
  dashboard: new DashboardView({ vm, root: qs('#view-dashboard') }),
  attendance: new AttendanceView({ vm, root: qs('#view-attendance') }),
  worklogs: new WorkLogView({ vm, root: qs('#view-worklogs') }),
  history: new HistoryView({ vm, root: qs('#view-history') }),
  settings: new SettingsView({ vm, root: qs('#view-settings') }),
};

let currentRoute = null;
let lastAuthState = null;

/* -------------------------------------------------------------------------- */
/* Theme                                                                      */
/* -------------------------------------------------------------------------- */

function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  document.documentElement.style.colorScheme = next;

  const meta = qs('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', next === 'dark' ? '#070D18' : '#1A73E8');
}

function syncThemeControls(theme) {
  const isDark = theme === 'dark';

  if (themeToggle) {
    const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
    themeToggle.setAttribute('aria-label', label);
    themeToggle.setAttribute('title', label);
    themeToggle.setAttribute('aria-pressed', String(isDark));
  }

  qsa('[data-theme-value]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.themeValue === theme));
  });
}

/* -------------------------------------------------------------------------- */
/* Routing                                                                    */
/* -------------------------------------------------------------------------- */

function showRoute(route) {
  if (!Object.hasOwn(ROUTES, route)) route = DEFAULT_ROUTE;
  if (currentRoute === route) return;

  qsa('.view', mainEl).forEach((section) => {
    section.hidden = section.dataset.view !== route;
  });

  qsa('[data-route]').forEach((link) => {
    if (link.dataset.route === route) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  if (pageTitle) pageTitle.textContent = ROUTES[route];
  document.title = `${ROUTES[route]} \u00b7 ${APP_NAME}`;

  views[route]?.onShow?.();

  if (currentRoute !== null) {
    mainEl.focus({ preventScroll: true });
  }
  currentRoute = route;
}

function handleRoute() {
  if (!vm.state.session) return;

  const raw = window.location.hash.replace(/^#\/?/, '');
  const route = raw.split('?')[0].split('/')[0] || DEFAULT_ROUTE;

  if (!Object.hasOwn(ROUTES, route)) {
    window.history.replaceState(null, '', `#/${DEFAULT_ROUTE}`);
    showRoute(DEFAULT_ROUTE);
    return;
  }

  showRoute(route);
}

/* -------------------------------------------------------------------------- */
/* Shell state                                                                */
/* -------------------------------------------------------------------------- */

function setUserChrome() {
  const name = vm.state.session?.technicianName ?? '';
  if (userName) userName.textContent = name || 'Technician';
  if (userInitials) userInitials.textContent = initials(name);
}

function syncShell() {
  const authenticated = Boolean(vm.state.session);

  appEl.hidden = !authenticated;
  loginEl.hidden = authenticated;

  if (!authenticated) {
    if (lastAuthState !== false) {
      currentRoute = null;
      qsa('.view', mainEl).forEach((section) => {
        section.hidden = true;
      });
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      document.title = `Sign in \u00b7 ${APP_NAME}`;
      loginView.onShow();
    }
    lastAuthState = false;
    return;
  }

  lastAuthState = true;
  setUserChrome();

  if (!window.location.hash.startsWith('#/')) {
    window.history.replaceState(null, '', `#/${DEFAULT_ROUTE}`);
  }
  handleRoute();
}

/* -------------------------------------------------------------------------- */
/* Event wiring                                                               */
/* -------------------------------------------------------------------------- */

vm.addEventListener('notify', (event) => {
  const { message, type } = event.detail;
  notify(message, type);
});

themeToggle?.addEventListener('click', () => {
  vm.setTheme(vm.state.theme === 'dark' ? 'light' : 'dark');
});

qsa('[data-theme-value]').forEach((button) => {
  button.addEventListener('click', () => vm.setTheme(button.dataset.themeValue));
});

qs('#logout-btn')?.addEventListener('click', () => vm.logout());

window.addEventListener('hashchange', () => {
  if (vm.state.session) handleRoute();
});

/* -------------------------------------------------------------------------- */
/* Boot                                                                       */
/* -------------------------------------------------------------------------- */

initConfirmDialog();
loginView.mount();
Object.values(views).forEach((view) => view.mount());

vm.init();

applyTheme(vm.state.theme);
syncThemeControls(vm.state.theme);
syncShell();

vm.subscribe(() => {
  applyTheme(vm.state.theme);
  syncThemeControls(vm.state.theme);
  syncShell();
});

document.documentElement.classList.remove('booting');
