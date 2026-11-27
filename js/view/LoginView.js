/**
 * LoginView - technician sign-in screen.
 * Validates locally, then delegates authentication to the ViewModel.
 */

import { qs } from '../utils/dom.js';

export class LoginView {
  constructor({ vm, root }) {
    this.vm = vm;
    this.root = root;
    this.form = null;
    this.nameInput = null;
    this.passwordInput = null;
    this.toggleButton = null;
    this.fields = {};
    this.errors = {};
  }

  mount() {
    this.form = qs('#login-form', this.root);
    this.nameInput = qs('#login-name', this.root);
    this.passwordInput = qs('#login-password', this.root);
    this.toggleButton = qs('#login-password-toggle', this.root);

    this.fields = {
      technicianName: qs('#login-name-field', this.root),
      password: qs('#login-password-field', this.root),
    };
    this.errors = {
      technicianName: qs('#login-name-error', this.root),
      password: qs('#login-password-error', this.root),
    };

    this.form.addEventListener('submit', (event) => this.#onSubmit(event));
    this.toggleButton.addEventListener('click', () => this.#togglePassword());

    this.nameInput.addEventListener('input', () => this.#clearError('technicianName'));
    this.passwordInput.addEventListener('input', () => this.#clearError('password'));

    this.onShow();
  }

  onShow() {
    if (!this.nameInput.value) {
      window.requestAnimationFrame(() => this.nameInput.focus({ preventScroll: true }));
    }
  }

  #onSubmit(event) {
    event.preventDefault();
    this.#clearAllErrors();

    const result = this.vm.login({
      technicianName: this.nameInput.value,
      password: this.passwordInput.value,
    });

    if (!result.ok) {
      if (result.errors.technicianName) this.#setError('technicianName', result.errors.technicianName);
      if (result.errors.password) this.#setError('password', result.errors.password);

      const firstInvalid = this.form.querySelector('.field--invalid input');
      firstInvalid?.focus();
      return;
    }

    this.form.reset();
    this.passwordInput.type = 'password';
    this.toggleButton.textContent = 'Show';
    this.toggleButton.setAttribute('aria-label', 'Show password');
  }

  #togglePassword() {
    const show = this.passwordInput.type === 'password';
    this.passwordInput.type = show ? 'text' : 'password';
    this.toggleButton.textContent = show ? 'Hide' : 'Show';
    this.toggleButton.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    this.passwordInput.focus({ preventScroll: true });
  }

  #setError(field, message) {
    const fieldNode = this.fields[field];
    const errorNode = this.errors[field];
    if (!fieldNode || !errorNode) return;

    fieldNode.classList.add('field--invalid');
    errorNode.textContent = message;
    errorNode.hidden = false;
    const input = fieldNode.querySelector('input');
    input?.setAttribute('aria-invalid', 'true');
  }

  #clearError(field) {
    const fieldNode = this.fields[field];
    const errorNode = this.errors[field];
    if (!fieldNode || !errorNode) return;

    fieldNode.classList.remove('field--invalid');
    errorNode.textContent = '';
    errorNode.hidden = true;
    const input = fieldNode.querySelector('input');
    input?.removeAttribute('aria-invalid');
  }

  #clearAllErrors() {
    this.#clearError('technicianName');
    this.#clearError('password');
  }
}
