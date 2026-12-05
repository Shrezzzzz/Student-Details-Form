'use strict';
/**
 * googleSheets.js — Google Sheets (Apps Script Web App) integration layer for StudentHub
 *
 * Acts as the sole persistence intermediary between the Express backend and the
 * user's Google Sheet (tab/table: StudentsTable).
 *
 * Expected columns in StudentsTable:
 *   StudentID | StudentName | DateOfBirth | Subject
 */

const axios = require('axios');

const TABLE_NAME = 'StudentsTable';
const DEFAULT_TIMEOUT_MS = 15000;

class GoogleSheetsError extends Error {
  /**
   * @param {string} code
   * @param {number} statusCode
   * @param {string} message
   */
  constructor(code, statusCode, message) {
    super(message);
    this.name = 'GoogleSheetsError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

function getConfig() {
  const scriptUrl = (process.env.GOOGLE_APPS_SCRIPT_URL || '').trim();
  const sharedSecret = (process.env.GOOGLE_APPS_SCRIPT_SECRET || '').trim();
  const parsedTimeout = Number.parseInt(process.env.GOOGLE_APPS_SCRIPT_TIMEOUT_MS || '', 10);
  const timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0
    ? parsedTimeout
    : DEFAULT_TIMEOUT_MS;

  return { scriptUrl, sharedSecret, timeoutMs };
}

function isPlaceholder(value) {
  if (!value) return true;
  const lower = value.toLowerCase();
  return (
    lower.startsWith('your-') ||
    lower.includes('replace-with') ||
    lower.includes('replace_with') ||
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
  const { scriptUrl, sharedSecret } = getConfig();
  return (
    !isPlaceholder(scriptUrl) &&
    !isPlaceholder(sharedSecret) &&
    isValidHttpUrl(scriptUrl)
  );
}

function assertConfigured() {
  const { scriptUrl, sharedSecret } = getConfig();
  if (!scriptUrl || isPlaceholder(scriptUrl)) {
    throw new GoogleSheetsError(
      'NOT_CONFIGURED',
      503,
      'GOOGLE_APPS_SCRIPT_URL is not configured in backend environment variables.'
    );
  }
  if (!isValidHttpUrl(scriptUrl)) {
    throw new GoogleSheetsError(
      'INVALID_CONFIG',
      503,
      'GOOGLE_APPS_SCRIPT_URL must be a valid HTTP/HTTPS URL.'
    );
  }
  if (!sharedSecret || isPlaceholder(sharedSecret)) {
    throw new GoogleSheetsError(
      'NOT_CONFIGURED',
      503,
      'GOOGLE_APPS_SCRIPT_SECRET is not configured in backend environment variables.'
    );
  }
  return { scriptUrl, sharedSecret };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractUpstreamMessage(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.error === 'string') return data.error;
  if (data.error && typeof data.error.message === 'string') return data.error.message;
  if (typeof data.message === 'string') return data.message;
  return '';
}

/**
 * Send a request to the Google Apps Script Web App endpoint.
 * Sends the shared secret in the HTTPS POST JSON body (since Apps Script doPost
 * does not expose custom HTTP headers) and never leaks URL or secret in errors.
 */
async function invokeAppsScript(payload, { retryable = false } = {}) {
  const { scriptUrl, sharedSecret } = assertConfigured();
  const { timeoutMs } = getConfig();
  const maxAttempts = retryable ? 3 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await axios.post(
        scriptUrl,
        { ...payload, secret: sharedSecret },
        {
          timeout: timeoutMs,
          maxRedirects: 5,
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          validateStatus: () => true,
        }
      );

      const status = response.status;
      let data = response.data;

      if (typeof data === 'string') {
        const trimmed = data.trim();
        if (trimmed.startsWith('<')) {
          throw new GoogleSheetsError(
            'APPS_SCRIPT_ACCESS_ERROR',
            502,
            'Google Apps Script returned an HTML page instead of JSON. Ensure the Web App is deployed with access set to "Anyone".'
          );
        }
        try {
          data = JSON.parse(trimmed);
        } catch {
          throw new GoogleSheetsError(
            'INVALID_UPSTREAM_RESPONSE',
            502,
            'Google Apps Script returned an unreadable non-JSON response.'
          );
        }
      }

      if (status === 401 || status === 403) {
        throw new GoogleSheetsError(
          'UPSTREAM_AUTH_ERROR',
          502,
          'Google Apps Script rejected the request. Check GOOGLE_APPS_SCRIPT_SECRET and deployment permissions.'
        );
      }

      if (status === 404) {
        throw new GoogleSheetsError(
          'APPS_SCRIPT_NOT_FOUND',
          502,
          'Google Apps Script endpoint returned 404. Verify GOOGLE_APPS_SCRIPT_URL.'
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
          throw new GoogleSheetsError(
            'RATE_LIMITED',
            429,
            'Google Apps Script is temporarily rate-limiting requests. Please try again shortly.'
          );
        }
        throw new GoogleSheetsError(
          'UPSTREAM_UNAVAILABLE',
          502,
          `Google Apps Script returned HTTP ${status}. Please try again.`
        );
      }

      if (status >= 400) {
        const upstreamMsg = extractUpstreamMessage(data);
        throw new GoogleSheetsError(
          'UPSTREAM_ERROR',
          502,
          upstreamMsg || `Google Apps Script returned HTTP ${status}.`
        );
      }

      if (data && typeof data === 'object' && data.success === false) {
        const msg = extractUpstreamMessage(data) || 'Google Apps Script reported failure.';
        if (/unauthorized/i.test(msg)) {
          throw new GoogleSheetsError(
            'UPSTREAM_AUTH_ERROR',
            502,
            'Google Apps Script rejected the shared secret. Check GOOGLE_APPS_SCRIPT_SECRET.'
          );
        }
        if (/already exists/i.test(msg)) {
          throw new GoogleSheetsError('DUPLICATE_STUDENT_ID', 409, msg);
        }
        if (/not found/i.test(msg)) {
          throw new GoogleSheetsError('NOT_FOUND', 404, msg);
        }
        throw new GoogleSheetsError('UPSTREAM_ERROR', 502, msg);
      }

      return data;
    } catch (err) {
      if (err instanceof GoogleSheetsError) {
        throw err;
      }

      if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
        if (retryable && attempt < maxAttempts) {
          await sleep(500 * attempt);
          continue;
        }
        throw new GoogleSheetsError(
          'GOOGLE_SHEETS_TIMEOUT',
          504,
          'Request timed out while communicating with Google Sheets.'
        );
      }

      if (retryable && attempt < maxAttempts) {
        await sleep(500 * attempt);
        continue;
      }

      throw new GoogleSheetsError(
        'GOOGLE_SHEETS_UNREACHABLE',
        502,
        'Unable to reach the Google Apps Script endpoint.'
      );
    }
  }
}

/**
 * Normalize dates (YYYY-MM-DD, ISO timestamps, DD/MM/YYYY, or spreadsheet serial numbers)
 * into ISO YYYY-MM-DD strings.
 */
function normalizeDate(val) {
  if (val === null || val === undefined || val === '') return '';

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

function mapRowToStudent(row) {
  if (!row || typeof row !== 'object') return null;
  const studentId = String(
    row.StudentID ?? row['Student ID'] ?? row.student_id ?? ''
  ).trim();
  const name = String(
    row.StudentName ?? row['Student Name'] ?? row.name ?? ''
  ).trim();
  const dob = normalizeDate(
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
    if (Array.isArray(data.rows)) return data.rows;
    if (Array.isArray(data.data)) return data.data;
  }
  throw new GoogleSheetsError(
    'INVALID_UPSTREAM_RESPONSE',
    502,
    'Google Apps Script list response must be an array or an object containing students.'
  );
}

// Coalesce concurrent in-flight list calls (no stale caching across requests)
let _inFlightList = null;

async function listStudents() {
  if (_inFlightList) return _inFlightList;

  _inFlightList = (async () => {
    const data = await invokeAppsScript({ action: 'list' }, { retryable: true });
    const rawRows = extractRowsArray(data);
    return rawRows.map(mapRowToStudent).filter(Boolean);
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
  await invokeAppsScript(
    {
      action: 'add',
      StudentID: student_id,
      StudentName: name,
      DateOfBirth: dob,
      Subject: subject,
    },
    { retryable: false }
  );
  return { student_id, name, dob, subject };
}

async function updateStudent({ student_id, name, dob, subject }) {
  await invokeAppsScript(
    {
      action: 'update',
      StudentID: student_id,
      StudentName: name,
      DateOfBirth: dob,
      Subject: subject,
    },
    { retryable: false }
  );
  return { student_id, name, dob, subject };
}

async function deleteStudent(studentId) {
  const normalizedId = String(studentId || '').trim();
  await invokeAppsScript(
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
      message: 'Set GOOGLE_APPS_SCRIPT_URL and GOOGLE_APPS_SCRIPT_SECRET in .env.',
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
      message: 'Connected to Google Sheets via Apps Script',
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
  GoogleSheetsError,
  isConfigured,
  listStudents,
  getStudentById,
  generateStudentId,
  addStudent,
  updateStudent,
  deleteStudent,
  getStatus,
  normalizeDate,
};
