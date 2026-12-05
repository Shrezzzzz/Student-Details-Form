'use strict';
require('dotenv').config();

const express  = require('express');
const path     = require('path');
const cors     = require('cors');
const Database = require('better-sqlite3');
const ExcelJS  = require('exceljs');
const fs       = require('fs');

const onedrive = require('./onedrive');

const app  = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

// ─── Database setup ──────────────────────────────────────────────────────────
const dbDir = path.join(__dirname, 'database');
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

const db = new Database(path.join(dbDir, 'students.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS students (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id   TEXT UNIQUE NOT NULL,
    name         TEXT NOT NULL,
    dob          TEXT NOT NULL,
    subject      TEXT NOT NULL,
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    sync_status  TEXT NOT NULL DEFAULT 'pending',
    excel_row_id TEXT
  );

  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// Add sync columns to existing DB if they were absent (migration)
try {
  db.exec(`ALTER TABLE students ADD COLUMN sync_status  TEXT NOT NULL DEFAULT 'pending'`);
} catch { /* column already exists */ }
try {
  db.exec(`ALTER TABLE students ADD COLUMN excel_row_id TEXT`);
} catch { /* column already exists */ }

// Seed default settings
const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
insertSetting.run('academic_term', 'Fall Semester');
insertSetting.run('id_prefix',     'STU-');
insertSetting.run('id_counter',    '1001');

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Helpers ─────────────────────────────────────────────────────────────────
function generateStudentId() {
  const prefix  = db.prepare("SELECT value FROM settings WHERE key = 'id_prefix'").get()?.value || 'STU-';
  const counter = parseInt(db.prepare("SELECT value FROM settings WHERE key = 'id_counter'").get()?.value || '1001', 10);
  let n = counter;
  while (true) {
    const candidate = `${prefix}${n}`;
    if (!db.prepare('SELECT 1 FROM students WHERE student_id = ?').get(candidate)) {
      db.prepare("UPDATE settings SET value = ? WHERE key = 'id_counter'").run(String(n + 1));
      return candidate;
    }
    n++;
  }
}

function formatDate(dateStr, fmt) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d)) return dateStr;
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const day = d.getDate(), month = d.getMonth(), year = d.getFullYear();
  const mm  = String(month + 1).padStart(2, '0');
  const dd  = String(day).padStart(2, '0');
  switch (fmt) {
    case 'DD/MM/YYYY':  return `${dd}/${mm}/${year}`;
    case 'YYYY-MM-DD':  return `${year}-${mm}-${dd}`;
    default:            return `${months[month]} ${day}, ${year}`;
  }
}

// ─── OneDrive sync helper (non-blocking, records failure) ─────────────────────
async function syncToOneDrive(student, operation = 'append') {
  if (!onedrive.isConfigured()) return;

  try {
    if (operation === 'append') {
      await onedrive.appendStudentRow(student);
    } else if (operation === 'update') {
      await onedrive.updateStudentRow(student);
    } else if (operation === 'delete') {
      await onedrive.deleteStudentRow(student.student_id);
    }
    // Mark synced
    db.prepare("UPDATE students SET sync_status = 'synced' WHERE student_id = ?")
      .run(student.student_id);
  } catch (err) {
    console.error(`[OneDrive] Sync failed for ${student.student_id}:`, err.message);
    // Mark failed so it can be retried
    db.prepare("UPDATE students SET sync_status = 'failed' WHERE student_id = ?")
      .run(student.student_id);
  }
}

// ════════════════════════════════════════════════════════════════════════════
// STUDENT ROUTES
// ════════════════════════════════════════════════════════════════════════════

// POST /api/students
app.post('/api/students', async (req, res) => {
  const { name, dob, subject } = req.body;
  if (!name?.trim())   return res.status(400).json({ error: 'Student name is required.' });
  if (!dob)            return res.status(400).json({ error: 'Date of birth is required.' });
  if (!subject)        return res.status(400).json({ error: 'Subject is required.' });
  if (!['Computer Science','Mathematics','Physics'].includes(subject))
    return res.status(400).json({ error: 'Invalid subject.' });

  try {
    const student_id = generateStudentId();
    db.prepare('INSERT INTO students (student_id, name, dob, subject, sync_status) VALUES (?, ?, ?, ?, ?)')
      .run(student_id, name.trim(), dob, subject, 'pending');

    const student = db.prepare('SELECT * FROM students WHERE student_id = ?').get(student_id);
    res.status(201).json(student);

    // Sync to OneDrive asynchronously — do NOT block the HTTP response
    syncToOneDrive(student, 'append');
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/students
app.get('/api/students', (req, res) => {
  const { subject, search } = req.query;
  let sql    = 'SELECT * FROM students WHERE 1=1';
  const params = [];
  if (subject && subject !== 'All') { sql += ' AND subject = ?'; params.push(subject); }
  if (search?.trim()) {
    sql += ' AND (LOWER(name) LIKE ? OR LOWER(student_id) LIKE ?)';
    const t = `%${search.trim().toLowerCase()}%`;
    params.push(t, t);
  }
  sql += ' ORDER BY created_at DESC';
  try { res.json(db.prepare(sql).all(...params)); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/students/:id
app.get('/api/students/:id', (req, res) => {
  const s = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
  if (!s) return res.status(404).json({ error: 'Student not found.' });
  res.json(s);
});

// PUT /api/students/:id
app.put('/api/students/:id', async (req, res) => {
  const { name, dob, subject } = req.body;
  if (!name?.trim())   return res.status(400).json({ error: 'Student name is required.' });
  if (!dob)            return res.status(400).json({ error: 'Date of birth is required.' });
  if (!subject)        return res.status(400).json({ error: 'Subject is required.' });
  if (!['Computer Science','Mathematics','Physics'].includes(subject))
    return res.status(400).json({ error: 'Invalid subject.' });

  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Student not found.' });

  try {
    db.prepare('UPDATE students SET name = ?, dob = ?, subject = ?, sync_status = ? WHERE id = ?')
      .run(name.trim(), dob, subject, 'pending', req.params.id);
    const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
    res.json(updated);
    syncToOneDrive(updated, 'update');
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/students/:id
app.delete('/api/students/:id', async (req, res) => {
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
  if (!student) return res.status(404).json({ error: 'Student not found.' });

  try {
    db.prepare('DELETE FROM students WHERE id = ?').run(req.params.id);
    res.json({ message: 'Student deleted.' });
    // Fire-and-forget delete from Excel
    if (onedrive.isConfigured()) {
      onedrive.deleteStudentRow(student.student_id).catch(e =>
        console.error('[OneDrive] Delete sync failed:', e.message)
      );
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ════════════════════════════════════════════════════════════════════════════
// STATS / RECENT / SETTINGS
// ════════════════════════════════════════════════════════════════════════════

app.get('/api/stats', (req, res) => {
  try {
    res.json({
      total:          db.prepare('SELECT COUNT(*) AS c FROM students').get().c,
      computerScience:db.prepare("SELECT COUNT(*) AS c FROM students WHERE subject='Computer Science'").get().c,
      mathematics:    db.prepare("SELECT COUNT(*) AS c FROM students WHERE subject='Mathematics'").get().c,
      physics:        db.prepare("SELECT COUNT(*) AS c FROM students WHERE subject='Physics'").get().c,
      pendingSync:    db.prepare("SELECT COUNT(*) AS c FROM students WHERE sync_status='pending' OR sync_status='failed'").get().c,
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/recent', (req, res) => {
  try {
    res.json(db.prepare('SELECT * FROM students ORDER BY created_at DESC LIMIT 3').all());
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/settings', (req, res) => {
  try {
    const rows = db.prepare('SELECT key, value FROM settings').all();
    const obj  = {};
    rows.forEach(r => { obj[r.key] = r.value; });
    res.json(obj);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/settings', (req, res) => {
  const { academic_term, id_prefix } = req.body;
  try {
    if (academic_term) db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run('academic_term', academic_term);
    if (id_prefix)     db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run('id_prefix', id_prefix.trim() || 'STU-');
    const rows = db.prepare('SELECT key, value FROM settings').all();
    const obj  = {};
    rows.forEach(r => { obj[r.key] = r.value; });
    res.json(obj);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ════════════════════════════════════════════════════════════════════════════
// EXCEL LOCAL EXPORT (ExcelJS — unchanged from before)
// ════════════════════════════════════════════════════════════════════════════

app.get('/api/export', async (req, res) => {
  const { subject, dateFormat, includeSummary, freezeHeader } = req.query;
  try {
    let sql    = 'SELECT * FROM students WHERE 1=1';
    const params = [];
    if (subject && subject !== 'All') { sql += ' AND subject = ?'; params.push(subject); }
    sql += ' ORDER BY student_id ASC';
    const students = db.prepare(sql).all(...params);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'StudentHub';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Student Records');
    sheet.columns = [
      { header: 'Student ID',    key: 'student_id', width: 14 },
      { header: 'Student Name',  key: 'name',       width: 28 },
      { header: 'Date of Birth', key: 'dob',        width: 18 },
      { header: 'Subject',       key: 'subject',    width: 22 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font      = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    headerRow.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA88F7A' } };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
    headerRow.height    = 24;

    students.forEach(s => {
      const row = sheet.addRow({
        student_id: s.student_id,
        name:       s.name,
        dob:        formatDate(s.dob, dateFormat || 'MMM DD, YYYY'),
        subject:    s.subject,
      });
      row.alignment = { vertical: 'middle' };
    });

    if (freezeHeader === 'true') {
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.columns.forEach(col => {
        let max = col.header?.length || 10;
        col.eachCell({ includeEmpty: false }, cell => {
          const v = cell.value ? String(cell.value) : '';
          if (v.length > max) max = v.length;
        });
        col.width = max + 4;
      });
    }

    sheet.eachRow((row, num) => {
      if (num > 1) row.eachCell(cell => {
        cell.fill = num % 2 === 0
          ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7F3EF' } }
          : { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
      });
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
      ['Computer Science','Mathematics','Physics'].forEach(dept => {
        const count = students.filter(s => s.subject === dept).length;
        sum.addRow({ dept, count, percent: total > 0 ? ((count/total)*100).toFixed(1) : '0.0' });
      });
      sum.addRow({});
      sum.addRow({ dept: 'Total', count: total, percent: '100.0' }).font = { bold: true };
    }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="StudentHub_Records.xlsx"');
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ════════════════════════════════════════════════════════════════════════════
// ONEDRIVE / MICROSOFT GRAPH ROUTES
// ════════════════════════════════════════════════════════════════════════════

// GET /api/onedrive/status — current connection state
app.get('/api/onedrive/status', async (req, res) => {
  try {
    if (!onedrive.isConfigured()) {
      return res.json({
        connected:   false,
        configured:  false,
        status:      'not_configured',
        message:     'Azure App Registration not configured. Fill in .env file.',
      });
    }
    const status = await onedrive.getStatus();
    // Count pending records
    const pending = db.prepare(
      "SELECT COUNT(*) AS c FROM students WHERE sync_status='pending' OR sync_status='failed'"
    ).get().c;
    res.json({ ...status, configured: true, pendingCount: pending });
  } catch (err) {
    res.json({ connected: false, configured: true, status: 'error', message: err.message });
  }
});

// GET /api/onedrive/connect — start OAuth2 flow
app.get('/api/onedrive/connect', async (req, res) => {
  try {
    const url = await onedrive.getAuthCodeUrl();
    res.redirect(url);
  } catch (err) {
    res.status(500).send(`
      <h2>Configuration Error</h2>
      <p>${err.message}</p>
      <p>Please fill in your Azure App Registration credentials in the <code>.env</code> file, then restart the server.</p>
      <a href="/">Back to StudentHub</a>
    `);
  }
});

// GET /api/onedrive/callback — OAuth2 redirect handler
app.get('/api/onedrive/callback', async (req, res) => {
  const { code, error, error_description } = req.query;

  if (error) {
    return res.send(`
      <h2>Authentication Failed</h2>
      <p><strong>${error}</strong>: ${error_description || ''}</p>
      <a href="/">Back to StudentHub</a>
    `);
  }

  if (!code) {
    return res.status(400).send('No authorization code received.');
  }

  try {
    await onedrive.handleCallback(code);

    // After auth, inspect the workbook and ensure the table exists
    try {
      await onedrive.ensureStudentsTable();
    } catch (inspectErr) {
      console.error('[OneDrive] Table setup warning:', inspectErr.message);
    }

    // Redirect back to the app
    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Connected — StudentHub</title>
        <style>
          body { font-family: Inter, sans-serif; display:flex; align-items:center; justify-content:center;
                 min-height:100vh; background:#F7F3EF; margin:0; }
          .box { background:#fff; border:1px solid #E5DCD4; border-radius:12px; padding:2rem 2.5rem;
                 text-align:center; max-width:400px; }
          h2   { color:#39332F; margin-bottom:.5rem; }
          p    { color:#81766E; margin-bottom:1.5rem; }
          a    { display:inline-block; background:#718A73; color:#fff; padding:.6rem 1.4rem;
                 border-radius:8px; text-decoration:none; font-weight:600; }
        </style>
      </head>
      <body>
        <div class="box">
          <h2>✅ Microsoft Account Connected</h2>
          <p>Your OneDrive workbook is linked and the StudentsTable is ready.</p>
          <a href="/">Return to StudentHub</a>
        </div>
        <script>
          // Auto-redirect after 3 seconds
          setTimeout(() => { window.location.href = '/'; }, 3000);
        </script>
      </body>
      </html>
    `);
  } catch (err) {
    console.error('[OneDrive] Callback error:', err.message);
    res.status(500).send(`
      <h2>Authentication Error</h2>
      <p>${err.message}</p>
      <a href="/">Back to StudentHub</a>
    `);
  }
});

// POST /api/onedrive/disconnect
app.post('/api/onedrive/disconnect', (req, res) => {
  try {
    onedrive.clearTokens();
    res.json({ message: 'Disconnected from Microsoft account.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/onedrive/test-connection
app.post('/api/onedrive/test-connection', async (req, res) => {
  try {
    if (!onedrive.isConfigured()) {
      return res.json({ success: false, message: 'Azure App Registration not configured.' });
    }
    const status = await onedrive.getStatus();
    if (!status.connected) {
      return res.json({ success: false, message: status.message });
    }
    // Try to inspect the workbook
    const info = await onedrive.inspectWorkbook();
    res.json({
      success:      true,
      message:      `Connected. Found ${info.worksheets.length} worksheet(s), ${info.tables.length} table(s).`,
      workbookName: status.workbookName,
      worksheets:   info.worksheets.map(w => w.name),
      tables:       info.tables.map(t => `${t.worksheet}/${t.tableName}`),
    });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// POST /api/onedrive/sync-pending — retry all failed / pending records
app.post('/api/onedrive/sync-pending', async (req, res) => {
  try {
    if (!onedrive.isConfigured()) {
      return res.json({ success: false, message: 'Azure App Registration not configured.' });
    }

    const pending = db.prepare(
      "SELECT * FROM students WHERE sync_status = 'pending' OR sync_status = 'failed' ORDER BY created_at ASC"
    ).all();

    if (pending.length === 0) {
      return res.json({ success: true, message: 'No pending records to sync.', synced: 0, failed: 0 });
    }

    // Ensure table exists first
    await onedrive.ensureStudentsTable();

    let synced = 0, failed = 0;

    for (const student of pending) {
      try {
        // Check if the row already exists in Excel to prevent duplicates
        const existing = await onedrive.findRowByStudentId(student.student_id);
        if (existing) {
          await onedrive.updateStudentRow(student);
        } else {
          await onedrive.appendStudentRow(student);
        }
        db.prepare("UPDATE students SET sync_status = 'synced' WHERE student_id = ?")
          .run(student.student_id);
        synced++;
      } catch (err) {
        console.error(`[OneDrive] Retry failed for ${student.student_id}:`, err.message);
        db.prepare("UPDATE students SET sync_status = 'failed' WHERE student_id = ?")
          .run(student.student_id);
        failed++;
      }
    }

    res.json({
      success: failed === 0,
      message: `Sync complete. ${synced} synced, ${failed} failed.`,
      synced,
      failed,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/onedrive/inspect — inspect workbook structure
app.get('/api/onedrive/inspect', async (req, res) => {
  try {
    const info = await onedrive.inspectWorkbook();
    res.json(info);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Catch-all ────────────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n✅  StudentHub running at http://localhost:${PORT}`);
  if (!onedrive.isConfigured()) {
    console.log('⚠️   OneDrive: Azure credentials not set. Fill in .env to enable cloud sync.\n');
  } else {
    console.log('☁️   OneDrive: Azure credentials loaded. Visit /api/onedrive/connect to authenticate.\n');
  }
});
