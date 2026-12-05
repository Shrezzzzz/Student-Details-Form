/**
 * onedrive.js — Microsoft Graph API integration for StudentHub
 *
 * Responsibilities:
 *  - MSAL OAuth2 auth-code flow (delegated permissions)
 *  - Resolving the OneDrive sharing link to a drive item
 *  - Inspecting / creating the StudentsTable
 *  - Appending, updating, finding rows by Student ID
 *  - Token persistence to disk (never exposed to the browser)
 */

'use strict';

require('dotenv').config();
const msal  = require('@azure/msal-node');
const axios = require('axios');
const fs    = require('fs');
const path  = require('path');

// ─── Configuration ─────────────────────────────────────────────────────────
const CLIENT_ID      = process.env.AZURE_CLIENT_ID      || '';
const TENANT_ID      = process.env.AZURE_TENANT_ID      || '';
const CLIENT_SECRET  = process.env.AZURE_CLIENT_SECRET  || '';
const REDIRECT_URI   = process.env.AZURE_REDIRECT_URI   || 'http://localhost:3000/api/onedrive/callback';
const SHARE_URL      = process.env.ONEDRIVE_SHARE_URL   || '';
const WORKSHEET_NAME = process.env.EXCEL_WORKSHEET_NAME || 'Student Records';
const TABLE_NAME     = process.env.EXCEL_TABLE_NAME     || 'StudentsTable';

const SCOPES         = ['Files.ReadWrite', 'User.Read', 'offline_access'];
const TOKEN_FILE     = path.join(__dirname, 'auth_tokens.json');
const GRAPH_BASE     = 'https://graph.microsoft.com/v1.0';

// ─── MSAL Confidential Client ───────────────────────────────────────────────
const msalConfig = {
  auth: {
    clientId:     CLIENT_ID,
    authority:    `https://login.microsoftonline.com/${TENANT_ID || 'common'}`,
    clientSecret: CLIENT_SECRET,
  },
  cache: {
    cachePlugin: null,   // we handle persistence ourselves below
  },
};

let _pca = null;

function getPCA() {
  if (!_pca) {
    _pca = new msal.ConfidentialClientApplication(msalConfig);
  }
  return _pca;
}

// ─── Token store (disk) ─────────────────────────────────────────────────────
let _tokenCache = null;

function loadTokens() {
  if (_tokenCache) return _tokenCache;
  if (fs.existsSync(TOKEN_FILE)) {
    try {
      _tokenCache = JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8'));
      return _tokenCache;
    } catch { _tokenCache = null; }
  }
  return null;
}

function saveTokens(tokens) {
  _tokenCache = tokens;
  fs.writeFileSync(TOKEN_FILE, JSON.stringify(tokens, null, 2), 'utf8');
}

function clearTokens() {
  _tokenCache = null;
  if (fs.existsSync(TOKEN_FILE)) fs.unlinkSync(TOKEN_FILE);
}

// ─── Auth-code URL generation ───────────────────────────────────────────────
async function getAuthCodeUrl() {
  if (!CLIENT_ID || CLIENT_ID === 'YOUR_CLIENT_ID_HERE') {
    throw new Error('Azure App Registration is not configured. Please fill in AZURE_CLIENT_ID in .env');
  }
  const pca = getPCA();
  const url = await pca.getAuthCodeUrl({
    scopes:      SCOPES,
    redirectUri: REDIRECT_URI,
  });
  return url;
}

// ─── Exchange code for tokens ───────────────────────────────────────────────
async function handleCallback(code) {
  const pca    = getPCA();
  const result = await pca.acquireTokenByCode({
    code,
    scopes:      SCOPES,
    redirectUri: REDIRECT_URI,
  });
  saveTokens({
    accessToken:    result.accessToken,
    refreshToken:   null,          // MSAL manages refresh internally via cache
    expiresOn:      result.expiresOn ? result.expiresOn.getTime() : Date.now() + 3600_000,
    account:        result.account,
    idTokenClaims:  result.idTokenClaims,
    // Also persist the full MSAL token cache so silent refresh works
    msalCache:      pca.getTokenCache().serialize(),
  });
  return result;
}

// ─── Get a valid access token (refresh silently if needed) ──────────────────
async function getAccessToken() {
  const tokens = loadTokens();
  if (!tokens) throw new Error('Not authenticated. Please connect your Microsoft account first.');

  const pca = getPCA();

  // Restore MSAL's internal cache from our persisted copy
  if (tokens.msalCache) {
    pca.getTokenCache().deserialize(tokens.msalCache);
  }

  // Try silent acquisition (MSAL handles refresh token internally)
  try {
    const account  = tokens.account;
    const silentReq = { account, scopes: SCOPES };
    const result    = await pca.acquireTokenSilent(silentReq);

    // Persist the refreshed state
    saveTokens({
      ...tokens,
      accessToken:  result.accessToken,
      expiresOn:    result.expiresOn ? result.expiresOn.getTime() : Date.now() + 3600_000,
      msalCache:    pca.getTokenCache().serialize(),
    });

    return result.accessToken;
  } catch (err) {
    // Silent refresh failed — user needs to re-authenticate
    clearTokens();
    throw new Error('Session expired. Please reconnect your Microsoft account.');
  }
}

// ─── Graph HTTP helpers ─────────────────────────────────────────────────────
async function graphGet(url, params = {}) {
  const token = await getAccessToken();
  const res   = await axios.get(url, {
    baseURL: GRAPH_BASE,
    headers: { Authorization: `Bearer ${token}` },
    params,
  });
  return res.data;
}

async function graphPost(url, data) {
  const token = await getAccessToken();
  const res   = await axios.post(url, data, {
    baseURL: GRAPH_BASE,
    headers: {
      Authorization:  `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  return res.data;
}

async function graphPatch(url, data) {
  const token = await getAccessToken();
  const res   = await axios.patch(url, data, {
    baseURL: GRAPH_BASE,
    headers: {
      Authorization:  `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  return res.data;
}

async function graphDelete(url) {
  const token = await getAccessToken();
  await axios.delete(url, {
    baseURL: GRAPH_BASE,
    headers: { Authorization: `Bearer ${token}` },
  });
}

// ─── Resolve sharing URL → driveId + itemId ─────────────────────────────────
let _resolvedItem = null;

async function resolveShareUrl() {
  if (_resolvedItem) return _resolvedItem;

  if (!SHARE_URL) throw new Error('ONEDRIVE_SHARE_URL is not set in .env');

  // Graph requires the share URL encoded as unpadded base64url
  const encoded = Buffer.from(SHARE_URL).toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sharesUrl = `${GRAPH_BASE}/shares/u!${encoded}/driveItem`;
  const item = await graphGet(sharesUrl);

  _resolvedItem = {
    driveId: item.parentReference?.driveId || item.remoteItem?.parentReference?.driveId,
    itemId:  item.id,
    name:    item.name,
  };

  if (!_resolvedItem.driveId) {
    // Try alternative path: item itself may carry the driveId
    _resolvedItem.driveId = item.remoteItem?.id
      ? item.remoteItem.parentReference?.driveId
      : null;
  }

  return _resolvedItem;
}

// Base path for all workbook calls
async function wbPath() {
  const item = await resolveShareUrl();
  return `${GRAPH_BASE}/drives/${item.driveId}/items/${item.itemId}/workbook`;
}

// ─── Inspect workbook ───────────────────────────────────────────────────────
async function inspectWorkbook() {
  const base   = await wbPath();
  const sheets = await graphGet(`${base}/worksheets`);
  const result = { worksheets: [], tables: [] };

  for (const ws of (sheets.value || [])) {
    result.worksheets.push({ id: ws.id, name: ws.name });
  }

  // List tables on each sheet
  for (const ws of result.worksheets) {
    try {
      const tables = await graphGet(`${base}/worksheets('${encodeURIComponent(ws.name)}')/tables`);
      for (const t of (tables.value || [])) {
        result.tables.push({ worksheet: ws.name, tableId: t.id, tableName: t.name });
      }
    } catch { /* sheet may have no tables */ }
  }

  return result;
}

// ─── Ensure StudentsTable exists ─────────────────────────────────────────────
async function ensureStudentsTable() {
  const base   = await wbPath();
  const info   = await inspectWorkbook();

  // Does the target worksheet exist?
  const sheetExists = info.worksheets.some(
    ws => ws.name.toLowerCase() === WORKSHEET_NAME.toLowerCase()
  );

  if (!sheetExists) {
    // Create the worksheet
    await graphPost(`${base}/worksheets`, { name: WORKSHEET_NAME });
  }

  // Does our table exist on that worksheet?
  const tableExists = info.tables.some(
    t => t.tableName === TABLE_NAME &&
         t.worksheet.toLowerCase() === WORKSHEET_NAME.toLowerCase()
  );

  if (!tableExists) {
    // Add the table: columns A–E on row 1
    await graphPost(
      `${base}/worksheets('${encodeURIComponent(WORKSHEET_NAME)}')/tables/add`,
      {
        address:    'A1:E1',
        hasHeaders: true,
      }
    );
    // Rename the table
    const tables = await graphGet(
      `${base}/worksheets('${encodeURIComponent(WORKSHEET_NAME)}')/tables`
    );
    const tbl = tables.value?.[tables.value.length - 1];
    if (tbl) {
      await graphPatch(`${base}/tables('${tbl.id}')`, { name: TABLE_NAME });
    }

    // Write header row
    await graphPatch(
      `${base}/worksheets('${encodeURIComponent(WORKSHEET_NAME)}')/range(address='A1:E1')`,
      {
        values: [['Student ID', 'Student Name', 'Date of Birth', 'Subject', 'Created At']],
      }
    );
  }

  return true;
}

// ─── Append a new student row ────────────────────────────────────────────────
async function appendStudentRow(student) {
  const base = await wbPath();
  await ensureStudentsTable();

  const dob = formatDobForExcel(student.dob);
  const createdAt = student.created_at
    ? new Date(student.created_at).toLocaleDateString('en-GB')
    : new Date().toLocaleDateString('en-GB');

  const result = await graphPost(
    `${base}/tables('${TABLE_NAME}')/rows/add`,
    {
      values: [[
        student.student_id,
        student.name,
        dob,
        student.subject,
        createdAt,
      ]],
    }
  );

  return result;
}

// ─── Find a row by Student ID ────────────────────────────────────────────────
async function findRowByStudentId(studentId) {
  const base = await wbPath();

  const rows = await graphGet(
    `${base}/tables('${TABLE_NAME}')/rows`
  );

  for (let i = 0; i < (rows.value || []).length; i++) {
    const row = rows.value[i];
    if (row.values?.[0]?.[0] === studentId) {
      return { index: row.index, values: row.values[0] };
    }
  }
  return null;
}

// ─── Update an existing row by Student ID ────────────────────────────────────
async function updateStudentRow(student) {
  const base = await wbPath();
  await ensureStudentsTable();

  const existing = await findRowByStudentId(student.student_id);
  if (!existing) {
    // Row doesn't exist in Excel yet — append it instead
    return appendStudentRow(student);
  }

  const dob = formatDobForExcel(student.dob);
  const createdAt = student.created_at
    ? new Date(student.created_at).toLocaleDateString('en-GB')
    : existing.values[4] || '';

  await graphPatch(
    `${base}/tables('${TABLE_NAME}')/rows/itemAt(index=${existing.index})`,
    {
      values: [[
        student.student_id,
        student.name,
        dob,
        student.subject,
        createdAt,
      ]],
    }
  );

  return true;
}

// ─── Delete a row by Student ID ──────────────────────────────────────────────
async function deleteStudentRow(studentId) {
  const base = await wbPath();

  const existing = await findRowByStudentId(studentId);
  if (!existing) return false;  // already gone

  await graphPost(
    `${base}/tables('${TABLE_NAME}')/rows/itemAt(index=${existing.index})/delete`,
    {}
  );

  return true;
}

// ─── Read all rows from table ────────────────────────────────────────────────
async function readAllRows() {
  const base = await wbPath();
  const rows = await graphGet(
    `${base}/tables('${TABLE_NAME}')/rows`
  );
  return (rows.value || []).map(r => ({
    student_id: r.values?.[0]?.[0] || '',
    name:       r.values?.[0]?.[1] || '',
    dob:        r.values?.[0]?.[2] || '',
    subject:    r.values?.[0]?.[3] || '',
    created_at: r.values?.[0]?.[4] || '',
  }));
}

// ─── Connection status ───────────────────────────────────────────────────────
async function getStatus() {
  const tokens = loadTokens();
  if (!tokens) {
    return { connected: false, status: 'disconnected', message: 'Not authenticated' };
  }

  try {
    const me = await graphGet(`${GRAPH_BASE}/me`);
    const item = await resolveShareUrl();
    return {
      connected:   true,
      status:      'connected',
      userEmail:   me.mail || me.userPrincipalName,
      userName:    me.displayName,
      workbookName: item.name,
      message:     'Connected',
    };
  } catch (err) {
    return {
      connected: false,
      status:    'error',
      message:   err.message,
    };
  }
}

// ─── Helper: format DOB for Excel ────────────────────────────────────────────
function formatDobForExcel(dob) {
  if (!dob) return '';
  try {
    const d = new Date(dob + 'T00:00:00');
    if (isNaN(d)) return dob;
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${d.getFullYear()}`;
  } catch { return dob; }
}

// ─── Exports ─────────────────────────────────────────────────────────────────
module.exports = {
  getAuthCodeUrl,
  handleCallback,
  getAccessToken,
  getStatus,
  inspectWorkbook,
  ensureStudentsTable,
  appendStudentRow,
  updateStudentRow,
  deleteStudentRow,
  findRowByStudentId,
  readAllRows,
  clearTokens,
  isConfigured: () => !!(CLIENT_ID && CLIENT_ID !== 'YOUR_CLIENT_ID_HERE' && CLIENT_SECRET && CLIENT_SECRET !== 'YOUR_CLIENT_SECRET_HERE'),
};
