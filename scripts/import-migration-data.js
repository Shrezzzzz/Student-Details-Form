'use strict';
/**
 * One-time helper script to import preserved student records from migration-data.json
 * into Google Sheets (StudentsTable) via Google Apps Script.
 *
 * Skips any StudentID that already exists in StudentsTable so existing rows
 * are never overwritten or duplicated.
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const googleSheets = require('../googleSheets');

async function main() {
  if (!googleSheets.isConfigured()) {
    console.error('Error: Set GOOGLE_APPS_SCRIPT_URL and GOOGLE_APPS_SCRIPT_SECRET in .env first.');
    process.exit(1);
  }

  const migrationPath = path.join(__dirname, '..', 'migration-data.json');
  if (!fs.existsSync(migrationPath)) {
    console.error('Error: migration-data.json not found.');
    process.exit(1);
  }

  const raw = JSON.parse(fs.readFileSync(migrationPath, 'utf8'));
  const records = Array.isArray(raw.students) ? raw.students : [];
  if (records.length === 0) {
    console.log('No student records found in migration-data.json.');
    return;
  }

  const existing = await googleSheets.listStudents();
  const existingIds = new Set(existing.map((s) => s.student_id));

  let added = 0;
  let skipped = 0;

  for (const r of records) {
    if (existingIds.has(r.student_id)) {
      console.log(`Skipped ${r.student_id} (${r.name}) — already exists in StudentsTable.`);
      skipped++;
      continue;
    }

    await googleSheets.addStudent({
      student_id: r.student_id,
      name: r.name,
      dob: r.dob,
      subject: r.subject,
    });
    console.log(`Imported ${r.student_id} (${r.name}).`);
    added++;
  }

  console.log(`\nDone. Added: ${added}, Skipped: ${skipped}.`);
}

main().catch((err) => {
  console.error('Import failed:', err.message);
  process.exit(1);
});
