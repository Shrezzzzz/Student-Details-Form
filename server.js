'use strict';
require('dotenv').config();

const express = require('express');
const path = require('path');
const cors = require('cors');
const ExcelJS = require('exceljs');

const powerAutomate = require('./powerAutomate');

const app = express();
const PORT = Number.parseInt(process.env.PORT || '3000', 10);

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── In-memory UI administration preferences (no SQLite, no localStorage) ─────
const ALLOWED_TERMS = ['Fall Semester', 'Spring Semester', 'Summer Semester'];
const appSettings = {
  academic_term: 'Fall Semester',
  id_prefix: 'STU-',
};

// ─── Date helpers ─────────────────────────────────────────────────────────────
function formatDate(dateStr, fmt) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return dateStr;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = d.getDate();
  const month = d.getMonth();
  const year = d.getFullYear();
  const mm = String(month + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  switch (fmt) {
    case 'DD/MM/YYYY': return `${dd}/${mm}/${year}`;
    case 'YYYY-MM-DD': return `${year}-${mm}-${dd}`;
    default:           return `${months[month]} ${day}, ${year}`;
  }
}

// ─── Validation ───────────────────────────────────────────────────────────────
const ALLOWED_SUBJECTS = ['Computer Science', 'Mathematics', 'Physics'];
const STUDENT_ID_RE = /^[A-Za-z0-9_-]{2,32}$/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function extractStudentPayload(body = {}) {
  const rawId = body.student_id ?? body.StudentID;
  const rawName = body.name ?? body.StudentName;
  const rawDob = body.dob ?? body.DateOfBirth;
  const rawSubject = body.subject ?? body.Subject;

  return {
    student_id: rawId !== undefined && rawId !== null ? String(rawId).trim() : '',
    name: typeof rawName === 'string' ? rawName.trim() : '',
    dob: typeof rawDob === 'string' ? rawDob.trim() : '',
    subject: typeof rawSubject === 'string' ? rawSubject.trim() : '',
  };
}

function isValidPastIsoDate(dob) {
  const match = dob.match(ISO_DATE_RE);
  if (!match) return false;

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (year < 1900) return false;

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return false;
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  return dob < todayIso;
}

function validateStudentInput({ name, dob, subject, student_id }, { requireStudentId = false } = {}) {
  const fields = {};

  if (requireStudentId || student_id) {
    if (!student_id || !STUDENT_ID_RE.test(student_id)) {
      fields.student_id = 'StudentID must be 2-32 characters (letters, numbers, hyphens, or underscores).';
    }
  }

  if (!name) {
    fields.name = 'Student name is required.';
  } else if (name.length < 2 || name.length > 100) {
    fields.name = 'Student name must be between 2 and 100 characters.';
  } else if (/[\r\n\t\0]/.test(name)) {
    fields.name = 'Student name contains invalid characters.';
  }

  if (!dob) {
    fields.dob = 'Date of birth is required.';
  } else if (!isValidPastIsoDate(dob)) {
    fields.dob = 'Please provide a valid past date of birth in YYYY-MM-DD format.';
  }

  if (!subject) {
    fields.subject = 'Subject is required.';
  } else if (!ALLOWED_SUBJECTS.includes(subject)) {
    fields.subject = `Subject must be one of: ${ALLOWED_SUBJECTS.join(', ')}.`;
  }

  const messages = Object.values(fields);
  if (messages.length > 0) {
    return { error: messages[0], fields };
  }
  return null;
}

function validateStudentIdParam(studentId) {
  const clean = String(studentId || '').trim();
  if (!clean || !STUDENT_ID_RE.test(clean)) {
    return null;
  }
  return clean;
}

// ─── Error wrapper ────────────────────────────────────────────────────────────
function apiError(res, err) {
  console.error('[API Error]', err.code || 'INTERNAL_ERROR', err.message);
  if (err instanceof powerAutomate.PowerAutomateError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
  }
  return res.status(500).json({
    error: 'An unexpected server error occurred.',
    code: 'INTERNAL_ERROR',
  });
}

// ════════════════════════════════════════════════════════════════════════════
// HEALTH & POWER AUTOMATE INTEGRATION ROUTES
// ════════════════════════════════════════════════════════════════════════════

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    configured: powerAutomate.isConfigured(),
    tableName: powerAutomate.TABLE_NAME,
  });
});

app.get('/api/power-automate/status', async (req, res) => {
  try {
    const status = await powerAutomate.getStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({
      configured: powerAutomate.isConfigured(),
      connected: false,
      status: 'error',
      tableName: powerAutomate.TABLE_NAME,
      message: 'Failed to check Power Automate status.',
    });
  }
});

app.post('/api/power-automate/test-connection', async (req, res) => {
  try {
    const status = await powerAutomate.getStatus();
    if (!status.configured) {
      return res.status(503).json({
        success: false,
        code: 'NOT_CONFIGURED',
        message: status.message,
      });
    }
    if (!status.connected) {
      return res.status(502).json({
        success: false,
        code: status.code || 'UPSTREAM_ERROR',
        message: status.message,
      });
    }
    return res.json({
      success: true,
      message: `Connected to ${status.tableName} via Power Automate (${status.rowCount} record(s) found).`,
      tableName: status.tableName,
      rowCount: status.rowCount,
    });
  } catch (err) {
    return apiError(res, err);
  }
});

// ════════════════════════════════════════════════════════════════════════════
// STUDENT ROUTES — persisted in OneDrive Excel (StudentsTable) via Power Automate
// ════════════════════════════════════════════════════════════════════════════

// POST /api/students — ADD student
app.post('/api/students', async (req, res) => {
  const payload = extractStudentPayload(req.body);
  const validationErr = validateStudentInput(payload);
  if (validationErr) {
    return res.status(400).json(validationErr);
  }

  try {
    let studentId = payload.student_id;
    if (studentId) {
      const existing = await powerAutomate.getStudentById(studentId);
      if (existing) {
        return res.status(409).json({
          error: `StudentID "${studentId}" already exists.`,
          code: 'DUPLICATE_STUDENT_ID',
        });
      }
    } else {
      studentId = await powerAutomate.generateStudentId(appSettings.id_prefix);
    }

    const student = await powerAutomate.addStudent({
      student_id: studentId,
      name: payload.name,
      dob: payload.dob,
      subject: payload.subject,
    });

    return res.status(201).json({
      success: true,
      message: 'Student registered successfully.',
      student,
    });
  } catch (err) {
    return apiError(res, err);
  }
});

// GET /api/students — GET all students (with optional subject & search filters)
app.get('/api/students', async (req, res) => {
  const { subject, search } = req.query;
  try {
    let rows = await powerAutomate.listStudents();

    if (subject && subject !== 'All') {
      rows = rows.filter((r) => r.subject === subject);
    }
    if (typeof search === 'string' && search.trim()) {
      const q = search.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.student_id.toLowerCase().includes(q)
      );
    }

    rows.sort((a, b) => b.student_id.localeCompare(a.student_id, undefined, { numeric: true }));
    return res.json({
      success: true,
      count: rows.length,
      students: rows,
    });
  } catch (err) {
    return apiError(res, err);
  }
});

// GET /api/students/:studentId — GET one student by StudentID
app.get('/api/students/:studentId', async (req, res) => {
  const studentId = validateStudentIdParam(req.params.studentId);
  if (!studentId) {
    return res.status(400).json({ error: 'Invalid StudentID format.' });
  }

  try {
    const student = await powerAutomate.getStudentById(studentId);
    if (!student) {
      return res.status(404).json({ error: `Student "${studentId}" not found.` });
    }
    return res.json({
      success: true,
      student,
    });
  } catch (err) {
    return apiError(res, err);
  }
});

// PUT /api/students/:studentId — UPDATE student by StudentID
app.put('/api/students/:studentId', async (req, res) => {
  const studentId = validateStudentIdParam(req.params.studentId);
  if (!studentId) {
    return res.status(400).json({ error: 'Invalid StudentID format.' });
  }

  const payload = extractStudentPayload(req.body);
  const validationErr = validateStudentInput({ ...payload, student_id: studentId }, { requireStudentId: true });
  if (validationErr) {
    return res.status(400).json(validationErr);
  }

  try {
    const existing = await powerAutomate.getStudentById(studentId);
    if (!existing) {
      return res.status(404).json({ error: `Student "${studentId}" not found.` });
    }

    const updated = await powerAutomate.updateStudent({
      student_id: studentId,
      name: payload.name,
      dob: payload.dob,
      subject: payload.subject,
    });

    return res.json({
      success: true,
      message: 'Student updated successfully.',
      student: updated,
    });
  } catch (err) {
    return apiError(res, err);
  }
});

// DELETE /api/students/:studentId — DELETE student by StudentID
app.delete('/api/students/:studentId', async (req, res) => {
  const studentId = validateStudentIdParam(req.params.studentId);
  if (!studentId) {
    return res.status(400).json({ error: 'Invalid StudentID format.' });
  }

  try {
    const existing = await powerAutomate.getStudentById(studentId);
    if (!existing) {
      return res.status(404).json({ error: `Student "${studentId}" not found.` });
    }

    await powerAutomate.deleteStudent(studentId);
    return res.json({
      success: true,
      message: 'Student deleted successfully.',
      student_id: studentId,
    });
  } catch (err) {
    return apiError(res, err);
  }
});

// ════════════════════════════════════════════════════════════════════════════
// STATS / RECENT (computed directly from live Excel records)
// ════════════════════════════════════════════════════════════════════════════

app.get('/api/stats', async (req, res) => {
  try {
    const all = await powerAutomate.listStudents();
    return res.json({
      success: true,
      total: all.length,
      computerScience: all.filter((s) => s.subject === 'Computer Science').length,
      mathematics: all.filter((s) => s.subject === 'Mathematics').length,
      physics: all.filter((s) => s.subject === 'Physics').length,
    });
  } catch (err) {
    return apiError(res, err);
  }
});

app.get('/api/recent', async (req, res) => {
  try {
    const all = await powerAutomate.listStudents();
    const sorted = [...all].sort((a, b) =>
      b.student_id.localeCompare(a.student_id, undefined, { numeric: true })
    );
    return res.json({
      success: true,
      students: sorted.slice(0, 3),
    });
  } catch (err) {
    return apiError(res, err);
  }
});

// ════════════════════════════════════════════════════════════════════════════
// SETTINGS (in-memory preferences)
// ════════════════════════════════════════════════════════════════════════════

app.get('/api/settings', (req, res) => {
  res.json({ ...appSettings });
});

app.put('/api/settings', (req, res) => {
  const { academic_term, id_prefix } = req.body || {};

  if (academic_term !== undefined) {
    if (!ALLOWED_TERMS.includes(academic_term)) {
      return res.status(400).json({
        error: `Academic term must be one of: ${ALLOWED_TERMS.join(', ')}.`,
      });
    }
    appSettings.academic_term = academic_term;
  }

  if (id_prefix !== undefined) {
    const cleanPrefix = String(id_prefix).trim();
    if (!/^[A-Za-z0-9_-]{1,12}$/.test(cleanPrefix)) {
      return res.status(400).json({
        error: 'Student ID prefix must be 1-12 characters (letters, numbers, hyphens, or underscores).',
      });
    }
    appSettings.id_prefix = cleanPrefix;
  }

  return res.json({
    success: true,
    message: 'Settings updated.',
    ...appSettings,
  });
});

// ════════════════════════════════════════════════════════════════════════════
// LOCAL EXCEL EXPORT (downloads formatted .xlsx snapshot via ExcelJS)
// ════════════════════════════════════════════════════════════════════════════

app.get('/api/export', async (req, res) => {
  const { subject, dateFormat, includeSummary, freezeHeader } = req.query;
  try {
    let students = await powerAutomate.listStudents();
    if (subject && subject !== 'All') {
      students = students.filter((s) => s.subject === subject);
    }
    students.sort((a, b) => a.student_id.localeCompare(b.student_id, undefined, { numeric: true }));

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'StudentHub';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Student Records');
    sheet.columns = [
      { header: 'Student ID',    key: 'student_id', width: 16 },
      { header: 'Student Name',  key: 'name',       width: 28 },
      { header: 'Date of Birth', key: 'dob',        width: 18 },
      { header: 'Subject',       key: 'subject',    width: 22 },
    ];

    const hdr = sheet.getRow(1);
    hdr.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    hdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA88F7A' } };
    hdr.alignment = { vertical: 'middle', horizontal: 'center' };
    hdr.height = 24;

    students.forEach((s) => {
      const row = sheet.addRow({
        student_id: s.student_id,
        name: s.name,
        dob: formatDate(s.dob, dateFormat || 'MMM DD, YYYY'),
        subject: s.subject,
      });
      row.alignment = { vertical: 'middle' };
    });

    if (freezeHeader === 'true') {
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.columns.forEach((col) => {
        let max = col.header?.length || 10;
        col.eachCell({ includeEmpty: false }, (cell) => {
          const v = String(cell.value || '');
          if (v.length > max) max = v.length;
        });
        col.width = max + 4;
      });
    }

    sheet.eachRow((row, num) => {
      if (num > 1) {
        row.eachCell((cell) => {
          cell.fill = num % 2 === 0
            ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7F3EF' } }
            : { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
        });
      }
    });

    if (includeSummary === 'true') {
      const sum = workbook.addWorksheet('Department Summary');
      sum.columns = [
        { header: 'Department',              key: 'dept',    width: 24 },
        { header: 'Number of Students',      key: 'count',   width: 22 },
        { header: 'Percentage of Total (%)', key: 'percent', width: 26 },
      ];
      const sh = sum.getRow(1);
      sh.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      sh.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA88F7A' } };
      sh.alignment = { vertical: 'middle', horizontal: 'center' };
      sh.height = 24;
      const total = students.length;
      ALLOWED_SUBJECTS.forEach((dept) => {
        const count = students.filter((s) => s.subject === dept).length;
        sum.addRow({ dept, count, percent: total > 0 ? ((count / total) * 100).toFixed(1) : '0.0' });
      });
      sum.addRow({});
      sum.addRow({ dept: 'Total', count: total, percent: '100.0' }).font = { bold: true };
    }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="StudentHub_Records.xlsx"');
    await workbook.xlsx.write(res);
    return res.end();
  } catch (err) {
    return apiError(res, err);
  }
});

// ─── API 404 guard (never fall through to HTML for /api/*) ────────────────────
app.use('/api', (req, res) => {
  res.status(404).json({
    error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    code: 'ENDPOINT_NOT_FOUND',
  });
});

// ─── Catch-all ────────────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Start ────────────────────────────────────────────────────────────────────
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n✅  StudentHub running at http://localhost:${PORT}`);
    if (!powerAutomate.isConfigured()) {
      console.log('⚠️   Power Automate is not configured.');
      console.log('    Set POWER_AUTOMATE_FLOW_URL and POWER_AUTOMATE_SHARED_SECRET in .env\n');
    } else {
      console.log('⚡  Power Automate configured. All student data served from Excel Online (StudentsTable).\n');
    }
  });
}

module.exports = app;
