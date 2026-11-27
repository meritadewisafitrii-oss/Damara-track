/**
 * WorkLogModel - immutable work activity entity.
 *
 * Required properties (exact shape from the exam brief):
 * { id, technicianName, status, jobDesc, timestamp }
 */

import { isValidStatus } from '../utils/validators.js';

/**
 * Generate a unique identifier without external libraries.
 * crypto.randomUUID is available in secure contexts (localhost counts).
 */
export function createId(prefix = 'wl') {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const time = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${time}_${random}`;
}

export class WorkLogModel {
  /**
   * @param {{ id: string, technicianName: string, status: string, jobDesc: string, timestamp: string }} data
   */
  constructor({ id, technicianName, status, jobDesc, timestamp }) {
    this.id = id;
    this.technicianName = technicianName;
    this.status = status;
    this.jobDesc = jobDesc;
    this.timestamp = timestamp;
  }

  /**
   * Build a new entity with a generated id and an ISO timestamp.
   */
  static create({ technicianName, status, jobDesc }) {
    return new WorkLogModel({
      id: createId('wl'),
      technicianName: String(technicianName).trim(),
      status,
      jobDesc: String(jobDesc).trim(),
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Defensive rehydration: returns null for malformed records so one bad entry
   * cannot break the whole collection.
   * @returns {WorkLogModel|null}
   */
  static fromJSON(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const { id, technicianName, status, jobDesc, timestamp } = raw;

    if (typeof id !== 'string' || id.trim() === '') return null;
    if (typeof technicianName !== 'string' || technicianName.trim() === '') return null;
    if (!isValidStatus(status)) return null;
    if (typeof jobDesc !== 'string' || jobDesc.trim() === '') return null;
    if (typeof timestamp !== 'string' || Number.isNaN(Date.parse(timestamp))) return null;

    return new WorkLogModel({
      id: id.trim(),
      technicianName: technicianName.trim(),
      status,
      jobDesc: jobDesc.trim(),
      timestamp,
    });
  }

  /**
   * Plain object with exactly the required properties.
   */
  toJSON() {
    return {
      id: this.id,
      technicianName: this.technicianName,
      status: this.status,
      jobDesc: this.jobDesc,
      timestamp: this.timestamp,
    };
  }
}
