/**
 * StudentHub — Google Apps Script Web App
 *
 * Setup:
 * 1. Open your Google Sheet in Google Drive (https://sheets.google.com)
 * 2. Rename the sheet tab to: StudentsTable
 *    (Or leave it — this script will create the StudentsTable tab automatically)
 * 3. Go to Extensions -> Apps Script
 * 4. Replace Code.gs contents with this file
 * 5. Set SHARED_SECRET below to match GOOGLE_APPS_SCRIPT_SECRET in your .env
 * 6. Click Deploy -> New deployment -> Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 7. Copy the Web app URL into GOOGLE_APPS_SCRIPT_URL in your .env
 */

const SHEET_NAME = 'StudentsTable';
const HEADERS = ['StudentID', 'StudentName', 'DateOfBirth', 'Subject'];

// Replace with the exact same secret you set in GOOGLE_APPS_SCRIPT_SECRET in .env
// (Or set a Script Property named SHARED_SECRET in Project Settings)
const SHARED_SECRET = 'REPLACE_WITH_YOUR_SHARED_SECRET';

function getConfiguredSecret() {
  const propSecret = PropertiesService.getScriptProperties().getProperty('SHARED_SECRET');
  if (propSecret && propSecret.trim()) return propSecret.trim();
  return SHARED_SECRET;
}

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  return sheet;
}

function formatDob(val) {
  if (val === null || val === undefined || val === '') return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'UTC', 'yyyy-MM-dd');
  }
  return String(val).trim();
}

function readAllStudents(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, 4).getValues();
  const students = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const studentId = String(row[0] || '').trim();
    const name = String(row[1] || '').trim();
    const dob = formatDob(row[2]);
    const subject = String(row[3] || '').trim();
    if (!studentId && !name) continue;
    students.push({
      StudentID: studentId,
      StudentName: name,
      DateOfBirth: dob,
      Subject: subject,
    });
  }
  return students;
}

function findRowNumberById(sheet, studentId) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim() === studentId) {
      return i + 2; // 1-indexed sheet row
    }
  }
  return -1;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({
    success: true,
    message: 'StudentHub Google Apps Script endpoint is active. Use POST requests from the Express backend.',
  });
}

function doPost(e) {
  let payload;
  try {
    payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return jsonResponse({ success: false, error: 'Invalid JSON request body.' });
  }

  const expectedSecret = getConfiguredSecret();
  if (!expectedSecret || expectedSecret === 'REPLACE_WITH_YOUR_SHARED_SECRET') {
    return jsonResponse({ success: false, error: 'SHARED_SECRET is not configured in Apps Script.' });
  }
  if (!payload.secret || payload.secret !== expectedSecret) {
    return jsonResponse({ success: false, error: 'Unauthorized: invalid shared secret.' });
  }

  const action = String(payload.action || '').trim().toLowerCase();
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(10000);
    const sheet = getOrCreateSheet();

    if (action === 'list') {
      return jsonResponse({
        success: true,
        students: readAllStudents(sheet),
      });
    }

    if (action === 'add') {
      const studentId = String(payload.StudentID || '').trim();
      const name = String(payload.StudentName || '').trim();
      const dob = String(payload.DateOfBirth || '').trim();
      const subject = String(payload.Subject || '').trim();

      if (!studentId || !name || !dob || !subject) {
        return jsonResponse({ success: false, error: 'Missing required student fields.' });
      }
      if (findRowNumberById(sheet, studentId) !== -1) {
        return jsonResponse({ success: false, error: 'StudentID "' + studentId + '" already exists.' });
      }

      const nextRow = sheet.getLastRow() + 1;
      const range = sheet.getRange(nextRow, 1, 1, 4);
      range.setNumberFormat('@'); // store text cleanly without date auto-reformatting
      range.setValues([[studentId, name, dob, subject]]);
      return jsonResponse({ success: true });
    }

    if (action === 'update') {
      const studentId = String(payload.StudentID || '').trim();
      const name = String(payload.StudentName || '').trim();
      const dob = String(payload.DateOfBirth || '').trim();
      const subject = String(payload.Subject || '').trim();

      const rowNum = findRowNumberById(sheet, studentId);
      if (rowNum === -1) {
        return jsonResponse({ success: false, error: 'Student not found.' });
      }

      const range = sheet.getRange(rowNum, 1, 1, 4);
      range.setNumberFormat('@');
      range.setValues([[studentId, name, dob, subject]]);
      return jsonResponse({ success: true });
    }

    if (action === 'delete') {
      const studentId = String(payload.StudentID || '').trim();
      const rowNum = findRowNumberById(sheet, studentId);
      if (rowNum === -1) {
        return jsonResponse({ success: false, error: 'Student not found.' });
      }

      sheet.deleteRow(rowNum);
      return jsonResponse({ success: true });
    }

    return jsonResponse({ success: false, error: 'Unsupported action: ' + action });
  } catch (err) {
    return jsonResponse({ success: false, error: err && err.message ? err.message : 'Apps Script error' });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}
