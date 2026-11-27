/**
 * Validation and formatting helpers.
 * Pure functions only: no DOM access, no storage access.
 */

export const STATUSES = Object.freeze(['Present', 'Permission', 'Sick']);
export const NAME_MIN_LENGTH = 3;
export const NAME_MAX_LENGTH = 60;
export const JOB_DESC_MIN_LENGTH = 5;
export const JOB_DESC_MAX_LENGTH = 280;
export const PASSWORD_MIN_LENGTH = 6;

/** Demo-only credential. Client-side authentication is a simulation. */
export const DEMO_PASSWORD = 'damara123';

const NAME_PATTERN = /^[\p{L}][\p{L}\p{M}\s.'-]*$/u;

const DATE_LONG = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const DATE_SHORT = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const TIME = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const TIME_WITH_SECONDS = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const DATE_TIME = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function toDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isValidStatus(value) {
  return STATUSES.includes(value);
}

export function normalizeName(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

/**
 * Validate a technician name and return the normalized value.
 * @returns {{ valid: boolean, message?: string, value: string }}
 */
export function validateTechnicianName(value) {
  const name = normalizeName(value);

  if (!name) {
    return { valid: false, message: 'Technician name is required.', value: name };
  }
  if (name.length < NAME_MIN_LENGTH) {
    return { valid: false, message: `Technician name must be at least ${NAME_MIN_LENGTH} characters.`, value: name };
  }
  if (name.length > NAME_MAX_LENGTH) {
    return { valid: false, message: `Technician name must be at most ${NAME_MAX_LENGTH} characters.`, value: name };
  }
  if (!NAME_PATTERN.test(name)) {
    return { valid: false, message: 'Use letters, spaces, apostrophes, dots or hyphens only.', value: name };
  }
  return { valid: true, value: name };
}

export function validateJobDesc(value) {
  const text = String(value ?? '').trim();

  if (!text) {
    return { valid: false, message: 'Work description is required.', value: text };
  }
  if (text.length < JOB_DESC_MIN_LENGTH) {
    return { valid: false, message: `Work description must be at least ${JOB_DESC_MIN_LENGTH} characters.`, value: text };
  }
  if (text.length > JOB_DESC_MAX_LENGTH) {
    return { valid: false, message: `Work description must be at most ${JOB_DESC_MAX_LENGTH} characters.`, value: text };
  }
  return { valid: true, value: text };
}

function validateStatus(value) {
  if (!value) return { valid: false, message: 'Attendance status is required.' };
  if (!isValidStatus(value)) return { valid: false, message: 'Choose Present, Permission or Sick.' };
  return { valid: true };
}

export function validateLogin({ technicianName, password } = {}) {
  const errors = {};
  const name = validateTechnicianName(technicianName);
  const pass = String(password ?? '');

  if (!name.valid) errors.technicianName = name.message;
  if (!pass) {
    errors.password = 'Password is required.';
  } else if (pass.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    values: { technicianName: name.value, password: pass },
  };
}

export function validateAttendance({ technicianName, status } = {}) {
  const errors = {};
  const name = validateTechnicianName(technicianName);
  const statusResult = validateStatus(status);

  if (!name.valid) errors.technicianName = name.message;
  if (!statusResult.valid) errors.status = statusResult.message;

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    values: { technicianName: name.value, status },
  };
}

export function validateWorkLog({ technicianName, status, jobDesc } = {}) {
  const errors = {};
  const name = validateTechnicianName(technicianName);
  const statusResult = validateStatus(status);
  const desc = validateJobDesc(jobDesc);

  if (!name.valid) errors.technicianName = name.message;
  if (!statusResult.valid) errors.status = statusResult.message;
  if (!desc.valid) errors.jobDesc = desc.message;

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    values: { technicianName: name.value, status, jobDesc: desc.value },
  };
}

/** Local calendar key in the form YYYY-MM-DD (not UTC). */
export function dateKey(value = new Date()) {
  const date = toDate(value) ?? new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateLong(value) {
  const date = toDate(value);
  return date ? DATE_LONG.format(date) : '\u2014';
}

export function formatDateShort(value) {
  const date = toDate(value);
  return date ? DATE_SHORT.format(date) : '\u2014';
}

export function formatDateKey(key) {
  const parts = String(key ?? '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return '\u2014';
  const [year, month, day] = parts;
  return formatDateShort(new Date(year, month - 1, day));
}

export function formatTime(value, withSeconds = false) {
  const date = toDate(value);
  if (!date) return '\u2014';
  return withSeconds ? TIME_WITH_SECONDS.format(date) : TIME.format(date);
}

export function formatDateTime(value) {
  const date = toDate(value);
  return date ? DATE_TIME.format(date) : '\u2014';
}

/**
 * Human friendly relative time with a safe fallback to an absolute date.
 */
export function formatRelative(value) {
  const date = toDate(value);
  if (!date) return '\u2014';

  const diff = Date.now() - date.getTime();
  if (diff < 0) return formatDateTime(date);

  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24 && dateKey(date) === dateKey(new Date())) {
    return `${hours} h ago`;
  }

  const days = Math.floor(diff / 86400000);
  if (days < 7) return `${days} d ago`;
  return formatDateShort(date);
}

export function sortByNewest(records) {
  return [...records].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
}
