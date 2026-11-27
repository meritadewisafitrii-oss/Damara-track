/**
 * AttendanceModel - daily attendance entity.
 *
 * Stored shape:
 * { id, technicianName, status, date (YYYY-MM-DD), timestamp (ISO) }
 *
 * The extra "date" property enables O(1) duplicate checks per technician/day.
 */

import { dateKey, isValidStatus } from '../utils/validators.js';
import { createId } from './WorkLogModel.js';

export function normalizeName(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export class AttendanceModel {
  /**
   * @param {{ id: string, technicianName: string, status: string, date: string, timestamp: string }} data
   */
  constructor({ id, technicianName, status, date, timestamp }) {
    this.id = id;
    this.technicianName = technicianName;
    this.status = status;
    this.date = date;
    this.timestamp = timestamp;
  }

  static create({ technicianName, status, date = dateKey(), timestamp = new Date().toISOString() }) {
    return new AttendanceModel({
      id: createId('att'),
      technicianName: String(technicianName).trim(),
      status,
      date,
      timestamp,
    });
  }

  /**
   * Defensive rehydration. Invalid records are skipped by the ViewModel.
   * @returns {AttendanceModel|null}
   */
  static fromJSON(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const { id, technicianName, status, date, timestamp } = raw;

    if (typeof id !== 'string' || id.trim() === '') return null;
    if (typeof technicianName !== 'string' || technicianName.trim() === '') return null;
    if (!isValidStatus(status)) return null;
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    if (typeof timestamp !== 'string' || Number.isNaN(Date.parse(timestamp))) return null;

    return new AttendanceModel({
      id: id.trim(),
      technicianName: technicianName.trim(),
      status,
      date,
      timestamp,
    });
  }

  toJSON() {
    return {
      id: this.id,
      technicianName: this.technicianName,
      status: this.status,
      date: this.date,
      timestamp: this.timestamp,
    };
  }
}

/**
 * Duplicate guard: one record per technician (case-insensitive) per calendar day.
 */
export function findDuplicateAttendance(records, technicianName, date) {
  const targetName = normalizeName(technicianName);
  return records.find(
    (record) => record.date === date && normalizeName(record.technicianName) === targetName
  ) ?? null;
}
