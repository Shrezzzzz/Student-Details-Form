'use strict';
/**
 * powerAutomate.js — Microsoft Power Automate integration layer for StudentHub
 *
 * Acts as the sole persistence intermediary between the Express backend and the
 * existing OneDrive Excel Online workbook (table: StudentsTable).
 *
 * Expected Excel columns in StudentsTable:
 *   StudentID | StudentName | DateOfBirth | Subject
 */

const axios = require('axios');

const TABLE_NAME = 'StudentsTable';
const DEFAULT_TIMEOUT_MS = 15000;

class PowerAutomateError extends Error {
  /**
   * @param {string} code
   * @param {number} statusCode
   * @param {string} message
   */
  constructor(code, statusCode, message) {
    super(message);
    this.name = 'PowerAutomateError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

function getConfig() {
  const flowUrl = (process.env.POWER_AUTOMATE_FLOW_URL || '').trim();
  const sharedSecret = (process.env.POWER_AUTOMATE_SHARED_SECRET || '').trim();
  const parsedTimeout = Number.parseInt(process.env.POWER_AUTOMATE_TIMEOUT_MS || '', 10);
  const timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0
    ? parsedTimeout
    : DEFAULT_TIMEOUT_MS;

  return { flowUrl, sharedSecret, timeoutMs };
}

function isPlaceholder(value) {
  if (!value) return true;
  const lower = value.toLowerCase();
  return (
    lower.startsWith('your-') ||
    lower.includes('replace-with') ||
    lower === 'changeme'
  );
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isConfigured() {
  const { flowUrl, sharedSecret } = getConfig();
  return (
    !isPlaceholder(flowUrl) &&
    !isPlaceholder(sharedSecret) &&
    isValidHttpUrl(flowUrl)
  );
}

function assertConfigured() {
  const { flowUrl, sharedSecret } = getConfig();
  if (!flowUrl || isPlaceholder(flowUrl)) {
    throw new PowerAutomateError(
      'NOT_CONFIGURED',
      503,
      'POWER_AUTOMATE_FLOW_URL is not configured in backend environment variables.'
    );
  }
  if (!isValidHttpUrl(flowUrl)) {
    throw new PowerAutomateError(
      'INVALID_CONFIG',
      503,
      'POWER_AUTOMATE_FLOW_URL must be a valid HTTP/HTTPS URL.'
    );
  }
  if (!sharedSecret || isPlaceholder(sharedSecret)) {
    throw new PowerAutomateError(
      'NOT_CONFIGURED',
      503,
      'POWER_AUTOMATE_SHARED_SECRET is not configured in backend environment variables.'
    );
  }
  return { flowUrl, sharedSecret };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Send a request to the configured Power Automate HTTP trigger.
 * Never includes the flow URL or shared secret in thrown error messages.
 */
async function invokeFlow(payload, { retryable = false } = {}) {
  const { flowUrl, sharedSecret } = assertConfigured();
  const { timeoutMs } = getConfig();
  const maxAttempts = retryable ? 3 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await axios.post(flowUrl, payload, {
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'x-shared-secret': sharedSecret,
        },
        validateStatus: () => true,
      });

      const status = response.status;
      const data = response.data;

      if (status === 401 || status === 403) {
        throw new PowerAutomateError(
          'UPSTREAM_AUTH_ERROR',
          502,
          'Power Automate rejected the request. Check POWER_AUTOMATE_SHARED_SECRET and flow trigger signature.'
        );
      }

      if (status === 404) {
        if (payload.action !== 'list') {
          throw new PowerAutomateError('NOT_FOUND', 404, 'Student record not found in Excel.');
        }
        throw new PowerAutomateError(
          'POWER_AUTOMATE_NOT_FOUND',
          502,
          'Power Automate endpoint returned 404. Verify the flow is turned on and POWER_AUTOMATE_FLOW_URL is current.'
        );
      }

      if (status === 429 || status === 502 || status === 503 || status === 504) {
        if (retryable && attempt < maxAttempts) {
          const retryAfterSec = Number.parseInt(response.headers?.['retry-after'] || '1', 10);
          const waitMs = Math.min(Math.max(retryAfterSec, 1), 5) * 1000;
          await sleep(waitMs);
          continue;
        }
        if (status === 429) {
          throw new PowerAutomateError(
            'RATE_LIMITED',
            429,
            'Power Automate is currently throttling requests. Please try again shortly.'
          );
        }
        throw new PowerAutomateError(
          'UPSTREAM_UNAVAILABLE',
          502,
          `Power Automate returned HTTP ${status}. Please try again.`
        );
      }

      if (status >= 400) {
        const upstreamMsg = extractUpstreamMessage(data);
        throw new PowerAutomateError(
          'UPSTREAM_ERROR',
          502,
          upstreamMsg || `Power Automate returned HTTP ${status}.`
        );
      }

      if (typeof data === 'string' && data.trim().startsWith('<')) {
        throw new PowerAutomateError(
          'INVALID_UPSTREAM_RESPONSE',
          502,
          'Power Automate returned an unexpected HTML response instead of JSON.'
        );
      }

      if (data && typeof data === 'object' && data.success === false) {
        const msg = extractUpstreamMessage(data) || 'Power Automate flow reported failure.';
        if (/not found/i.test(msg)) {
          throw new PowerAutomateError('NOT_FOUND', 404, msg);
        }
        throw new PowerAutomateError('UPSTREAM_ERROR', 502, msg);
      }

      return data;
    } catch (err) {
      if (err instanceof PowerAutomateError) {
        throw err;
      }

      if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
        if (retryable && attempt < maxAttempts) {
          await sleep(500 * attempt);
          continue;
        }
        throw new PowerAutomateError(
          'POWER_AUTOMATE_TIMEOUT',
          504,
          'Power Automate request timed out while communicating with Excel Online.'
        );
      }

      if (retryable && attempt < maxAttempts) {
        await sleep(500 * attempt);
        continue;
      }

      throw new PowerAutomateError(
        'POWER_AUTOMATE_UNREACHABLE',
        502,
        'Unable to reach the Power Automate endpoint.'
      );
    }
  }
}

function extractUpstreamMessage(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.error === 'string') return data.error;
  if (data.error && typeof data.error.message === 'string') return data.error.message;
  if (typeof data.message === 'string') return data.message;
  return '';
}

/**
 * Normalize Excel dates (YYYY-MM-DD, ISO timestamps, DD/MM/YYYY, or Excel serial numbers)
 * into ISO YYYY-MM-DD strings.
 */
function normalizeDateFromExcel(val) {
  if (val === null || val === undefined || val === '') return '';

  // Excel serial date number (days since 1899-12-30)
  if (typeof val === 'number' || /^\d{4,6}(\.\d+)?$/.test(String(val).trim())) {
    const serial = Number(val);
    if (Number.isFinite(serial) && serial > 1 && serial < 2958466) {
      const utcMs = Math.round((serial - 25569) * 86400 * 1000);
      const d = new Date(utcMs);
      if (!Number.isNaN(d.getTime())) {
        return d.toISOString().slice(0, 10);
      }
    }
  }

  const str = String(val).trim();
  const isoPrefix = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoPrefix) return isoPrefix[1];

  const ddmmyyyy = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (ddmmyyyy) return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;

  return str;
}

function mapExcelRowToStudent(row) {
  if (!row || typeof row !== 'object') return null;
  const studentId = String(
    row.StudentID ?? row['Student ID'] ?? row.student_id ?? ''
  ).trim();
  const name = String(
    row.StudentName ?? row['Student Name'] ?? row.name ?? ''
  ).trim();
  const dob = normalizeDateFromExcel(
    row.DateOfBirth ?? row['Date of Birth'] ?? row.dob ?? ''
  );
  const subject = String(row.Subject ?? row.subject ?? '').trim();

  if (!studentId && !name) return null;

  return {
    student_id: studentId,
    name,
    dob,
    subject,
  };
}

function extractRowsArray(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    if (Array.isArray(data.students)) return data.students;
    if (Array.isArray(data.value)) return data.value;
    if (Array.isArray(data.data)) return data.data;
    if (Array.isArray(data.rows)) return data.rows;
    if (data.body && Array.isArray(data.body.value)) return data.body.value;
  }
  throw new PowerAutomateError(
    'INVALID_UPSTREAM_RESPONSE',
    502,
    'Power Automate list response must be an array or an object containing students/value.'
  );
}

// Coalesce concurrent in-flight list calls (no stale caching across requests)
let _inFlightList = null;

async function listStudents() {
  if (_inFlightList) return _inFlightList;

  _inFlightList = (async () => {
    const data = await invokeFlow({ action: 'list' }, { retryable: true });
    const rawRows = extractRowsArray(data);
    return rawRows.map(mapExcelRowToStudent).filter(Boolean);
  })();

  try {
    return await _inFlightList;
  } finally {
    _inFlightList = null;
  }
}

async function getStudentById(studentId) {
  const normalizedId = String(studentId || '').trim();
  const rows = await listStudents();
  return rows.find((s) => s.student_id === normalizedId) || null;
}

async function generateStudentId(prefix = 'STU-') {
  const cleanPrefix = (prefix || 'STU-').trim() || 'STU-';
  const rows = await listStudents();
  const usedIds = new Set(rows.map((r) => r.student_id));

  let maxNum = 1000;
  for (const r of rows) {
    if (r.student_id.startsWith(cleanPrefix)) {
      const suffix = r.student_id.slice(cleanPrefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = Number.parseInt(suffix, 10);
        if (n > maxNum) maxNum = n;
      }
    }
  }

  let candidateNum = maxNum + 1;
  while (usedIds.has(`${cleanPrefix}${candidateNum}`)) {
    candidateNum++;
  }
  return `${cleanPrefix}${candidateNum}`;
}

async function addStudent({ student_id, name, dob, subject }) {
  const payload = {
    action: 'add',
    StudentID: student_id,
    StudentName: name,
    DateOfBirth: dob,
    Subject: subject,
  };

  await invokeFlow(payload, { retryable: false });
  return { student_id, name, dob, subject };
}

async function updateStudent({ student_id, name, dob, subject }) {
  const payload = {
    action: 'update',
    StudentID: student_id,
    StudentName: name,
    DateOfBirth: dob,
    Subject: subject,
  };

  await invokeFlow(payload, { retryable: false });
  return { student_id, name, dob, subject };
}

async function deleteStudent(studentId) {
  const normalizedId = String(studentId || '').trim();
  await invokeFlow(
    {
      action: 'delete',
      StudentID: normalizedId,
    },
    { retryable: false }
  );
  return true;
}

async function getStatus() {
  if (!isConfigured()) {
    return {
      configured: false,
      connected: false,
      status: 'not_configured',
      tableName: TABLE_NAME,
      message: 'Set POWER_AUTOMATE_FLOW_URL and POWER_AUTOMATE_SHARED_SECRET in .env.',
    };
  }

  try {
    const rows = await listStudents();
    return {
      configured: true,
      connected: true,
      status: 'connected',
      tableName: TABLE_NAME,
      rowCount: rows.length,
      message: 'Connected to Excel Online via Power Automate',
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      status: 'error',
      tableName: TABLE_NAME,
      code: err.code || 'UPSTREAM_ERROR',
      message: err.message,
    };
  }
}

module.exports = {
  TABLE_NAME,
  PowerAutomateError,
  isConfigured,
  listStudents,
  getStudentById,
  generateStudentId,
  addStudent,
  updateStudent,
  deleteStudent,
  getStatus,
  normalizeDateFromExcel,
};
