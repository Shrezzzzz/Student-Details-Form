/* ═══════════════════════════════════════════════════════════
   StudentHub — Client-Side Application
   ═══════════════════════════════════════════════════════════ */

const API = '';  // same origin

/* ──────────────────────────────────────────────────────────
   STATE
────────────────────────────────────────────────────────── */
const state = {
  /* dashboard table */
  dash: {
    data: [], filtered: [],
    page: 1, perPage: 6,
    sortCol: 'created_at', sortDir: 'desc',
    search: '', subject: 'All',
  },
  /* records table */
  rec: {
    data: [], filtered: [],
    page: 1, perPage: 8,
    sortCol: 'student_id', sortDir: 'asc',
    search: '', subject: 'All',
  },
  deleteId: null,
  settings: {},
};

/* ──────────────────────────────────────────────────────────
   NAVIGATION
────────────────────────────────────────────────────────── */
const PAGE_TITLES = {
  'dashboard':       'Dashboard',
  'add-student':     'Add Student',
  'student-records': 'Student Records',
  'export-data':     'Export & Settings',
  'settings':        'Settings',
};

function navigateTo(pageId) {
  /* hide all pages */
  document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  /* show target */
  const page = document.getElementById(`page-${pageId}`);
  if (page) page.style.display = '';

  /* update active nav */
  const navItem = document.querySelector(`.nav-item[data-page="${pageId}"]`);
  if (navItem) navItem.classList.add('active');

  /* update topbar title */
  document.getElementById('topbar-title').textContent = PAGE_TITLES[pageId] || '';

  /* update document title */
  document.title = `StudentHub — ${PAGE_TITLES[pageId] || pageId}`;

  /* page-specific init */
  if (pageId === 'dashboard')       initDashboard();
  if (pageId === 'add-student')     initAddStudent();
  if (pageId === 'student-records') initRecords();
  if (pageId === 'export-data')     initExport();
  if (pageId === 'settings')        initSettings();
}

/* ──────────────────────────────────────────────────────────
   API HELPERS
────────────────────────────────────────────────────────── */
async function apiFetch(path, opts = {}) {
  const res = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Network error' }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

/* ──────────────────────────────────────────────────────────
   TOAST NOTIFICATIONS
────────────────────────────────────────────────────────── */
function toast(msg, type = 'success') {
  const container = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  const icon = type === 'success'
    ? `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`
    : `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
  t.innerHTML = icon + `<span>${msg}</span>`;
  container.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

/* ──────────────────────────────────────────────────────────
   VALIDATION
────────────────────────────────────────────────────────── */
function setError(id, msg) {
  const el = document.getElementById(id);
  if (el) el.textContent = msg;
}
function clearErrors(...ids) {
  ids.forEach(id => setError(id, ''));
}
function setInputError(input, hasError) {
  if (input) input.classList.toggle('error', hasError);
}

function validateStudentForm(nameId, dobId, subjectId, nameErrId, dobErrId, subErrId) {
  const name    = document.getElementById(nameId)?.value.trim();
  const dob     = document.getElementById(dobId)?.value;
  const subject = document.getElementById(subjectId)?.value;

  clearErrors(nameErrId, dobErrId, subErrId);
  setInputError(document.getElementById(nameId), false);
  setInputError(document.getElementById(dobId), false);
  setInputError(document.getElementById(subjectId), false);

  let valid = true;
  if (!name) {
    setError(nameErrId, 'Student name is required.');
    setInputError(document.getElementById(nameId), true);
    valid = false;
  }
  if (!dob) {
    setError(dobErrId, 'Please select a valid date of birth.');
    setInputError(document.getElementById(dobId), true);
    valid = false;
  } else {
    const d = new Date(dob);
    const now = new Date();
    if (isNaN(d) || d >= now) {
      setError(dobErrId, 'Please select a valid date of birth.');
      setInputError(document.getElementById(dobId), true);
      valid = false;
    }
  }
  if (!subject) {
    setError(subErrId, 'Please choose a subject.');
    setInputError(document.getElementById(subjectId), true);
    valid = false;
  }
  return valid;
}

/* ──────────────────────────────────────────────────────────
   DATE FORMATTING (client side display)
────────────────────────────────────────────────────────── */
function fmtDate(str) {
  if (!str) return '';
  const d = new Date(str + 'T00:00:00');
  if (isNaN(d)) return str;
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/* ──────────────────────────────────────────────────────────
   SUBJECT BADGES
────────────────────────────────────────────────────────── */
function subjectBadge(subject) {
  const cls = {
    'Computer Science': 'badge-cs',
    'Mathematics':      'badge-math',
    'Physics':          'badge-phys',
  }[subject] || 'badge-cs';
  return `<span class="badge ${cls}">${subject}</span>`;
}

/* ──────────────────────────────────────────────────────────
   SORTING & FILTERING HELPERS
────────────────────────────────────────────────────────── */
function applySort(data, col, dir) {
  return [...data].sort((a, b) => {
    let va = a[col] ?? '';
    let vb = b[col] ?? '';
    if (typeof va === 'string') va = va.toLowerCase();
    if (typeof vb === 'string') vb = vb.toLowerCase();
    if (va < vb) return dir === 'asc' ? -1 : 1;
    if (va > vb) return dir === 'asc' ? 1 : -1;
    return 0;
  });
}

function applyFilter(data, search, subject) {
  return data.filter(s => {
    const matchSearch = !search ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.student_id.toLowerCase().includes(search.toLowerCase());
    const matchSubject = subject === 'All' || s.subject === subject;
    return matchSearch && matchSubject;
  });
}

/* ──────────────────────────────────────────────────────────
   PAGINATION
────────────────────────────────────────────────────────── */
function buildPagination(containerId, showingId, total, page, perPage, onPage) {
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const start = total === 0 ? 0 : (page - 1) * perPage + 1;
  const end   = Math.min(page * perPage, total);

  document.getElementById(showingId).textContent =
    total === 0 ? 'No records' : `Showing ${start}–${end} of ${total} students`;

  const c = document.getElementById(containerId);
  c.innerHTML = '';

  const prev = document.createElement('button');
  prev.className = 'page-btn';
  prev.textContent = 'Previous';
  prev.disabled = page <= 1;
  prev.onclick = () => onPage(page - 1);
  c.appendChild(prev);

  for (let i = 1; i <= totalPages; i++) {
    const btn = document.createElement('button');
    btn.className = `page-btn${i === page ? ' active' : ''}`;
    btn.textContent = i;
    btn.onclick = () => onPage(i);
    c.appendChild(btn);
  }

  const next = document.createElement('button');
  next.className = 'page-btn';
  next.textContent = 'Next';
  next.disabled = page >= totalPages;
  next.onclick = () => onPage(page + 1);
  c.appendChild(next);
}

/* ═══════════════════════════════════════════════════════════
   PAGE: DASHBOARD
════════════════════════════════════════════════════════════ */
async function initDashboard() {
  await loadStats();
  await loadDashTable();
}

async function loadStats() {
  try {
    const stats = await apiFetch('/api/stats');
    document.getElementById('stat-total').textContent = stats.total;
    document.getElementById('stat-cs').textContent    = stats.computerScience;
    document.getElementById('stat-math').textContent  = stats.mathematics;
    document.getElementById('stat-phys').textContent  = stats.physics;
  } catch {
    /* non-fatal */
  }
}

async function loadDashTable() {
  try {
    const students = await apiFetch('/api/students');
    state.dash.data = students;
    renderDashTable();
  } catch (e) {
    toast('Failed to load students.', 'error');
  }
}

function renderDashTable() {
  const s = state.dash;
  let filtered = applyFilter(s.data, s.search, s.subject);
  filtered = applySort(filtered, s.sortCol, s.sortDir);
  s.filtered = filtered;

  const tbody = document.getElementById('dash-tbody');
  const empty = document.getElementById('dash-empty');
  const footer = document.getElementById('dash-table-footer');

  document.getElementById('dash-record-count').textContent =
    `${s.data.length} record${s.data.length !== 1 ? 's' : ''}`;

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = '';
    footer.style.display = 'none';
    return;
  }

  empty.style.display = 'none';
  footer.style.display = '';

  const page = s.page;
  const slice = filtered.slice((page - 1) * s.perPage, page * s.perPage);

  tbody.innerHTML = slice.map(st => `
    <tr>
      <td class="student-id-cell">${st.student_id}</td>
      <td><strong>${escHtml(st.name)}</strong></td>
      <td>${fmtDate(st.dob)}</td>
      <td>${subjectBadge(st.subject)}</td>
      <td>
        <div class="action-btns">
          <button class="action-btn" onclick="openEditModal(${st.id})" title="Edit">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="action-btn del" onclick="openDeleteModal(${st.id}, '${escHtml(st.name)}')" title="Delete">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
          </button>
        </div>
      </td>
    </tr>`).join('');

  buildPagination('dash-pagination', 'dash-showing',
    filtered.length, page, s.perPage,
    p => { state.dash.page = p; renderDashTable(); });

  updateSortHeaders('dash');
}

function resetDashFilters() {
  document.getElementById('dash-search').value = '';
  document.getElementById('dash-filter').value = 'All';
  state.dash.search  = '';
  state.dash.subject = 'All';
  state.dash.page    = 1;
  renderDashTable();
}

function clearDashForm() {
  ['dash-name','dash-dob','dash-subject'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
    setInputError(el, false);
  });
  clearErrors('dash-name-err','dash-dob-err','dash-subject-err');
}

/* ═══════════════════════════════════════════════════════════
   PAGE: ADD STUDENT
════════════════════════════════════════════════════════════ */
async function initAddStudent() {
  await loadRecentRegistrations();
}

async function loadRecentRegistrations() {
  try {
    const recent = await apiFetch('/api/recent');
    const list = document.getElementById('recent-list');
    if (recent.length === 0) {
      list.innerHTML = '<div class="recent-empty">No students registered yet.</div>';
      return;
    }
    list.innerHTML = recent.map(s => `
      <div class="recent-item">
        <div class="recent-info">
          <span class="recent-name">${escHtml(s.name)}</span>
          <span class="recent-id">${s.student_id}</span>
        </div>
        ${subjectBadge(s.subject)}
      </div>
    `).join('');
  } catch {
    /* non-fatal */
  }
}

function clearAddForm() {
  ['add-name','add-dob','add-subject'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
    setInputError(el, false);
  });
  clearErrors('add-name-err','add-dob-err','add-subject-err');
}

/* ═══════════════════════════════════════════════════════════
   PAGE: STUDENT RECORDS
════════════════════════════════════════════════════════════ */
async function initRecords() {
  await loadRecordsTable();
}

async function loadRecordsTable() {
  try {
    const students = await apiFetch('/api/students');
    state.rec.data = students;
    updateTabCounts(students);
    renderRecordsTable();
  } catch (e) {
    toast('Failed to load records.', 'error');
  }
}

function updateTabCounts(students) {
  document.getElementById('tab-all').textContent =
    students.length;
  document.getElementById('tab-cs').textContent =
    students.filter(s => s.subject === 'Computer Science').length;
  document.getElementById('tab-math').textContent =
    students.filter(s => s.subject === 'Mathematics').length;
  document.getElementById('tab-phys').textContent =
    students.filter(s => s.subject === 'Physics').length;
}

function renderRecordsTable() {
  const s = state.rec;
  let filtered = applyFilter(s.data, s.search, s.subject);
  filtered = applySort(filtered, s.sortCol, s.sortDir);
  s.filtered = filtered;

  const tbody = document.getElementById('rec-tbody');
  const empty = document.getElementById('rec-empty');
  const footer = document.getElementById('rec-table-footer');

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = '';
    footer.style.display = 'none';
    return;
  }

  empty.style.display = 'none';
  footer.style.display = '';

  const page = s.page;
  const slice = filtered.slice((page - 1) * s.perPage, page * s.perPage);

  tbody.innerHTML = slice.map(st => `
    <tr>
      <td class="student-id-cell">${st.student_id}</td>
      <td><strong>${escHtml(st.name)}</strong></td>
      <td>${fmtDate(st.dob)}</td>
      <td>${subjectBadge(st.subject)}</td>
      <td>
        <div class="action-btns">
          <button class="action-btn" onclick="openEditModal(${st.id})" title="Edit">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="action-btn del" onclick="openDeleteModal(${st.id}, '${escHtml(st.name)}')" title="Delete">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
          </button>
        </div>
      </td>
    </tr>`).join('');

  buildPagination('rec-pagination', 'rec-showing',
    filtered.length, page, s.perPage,
    p => { state.rec.page = p; renderRecordsTable(); });

  updateSortHeaders('rec');
}

function resetRecordFilters() {
  document.getElementById('rec-search').value = '';
  state.rec.search  = '';
  state.rec.subject = 'All';
  state.rec.page    = 1;
  document.querySelectorAll('#rec-tabs .filter-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.subject === 'All');
  });
  renderRecordsTable();
}

/* ═══════════════════════════════════════════════════════════
   PAGE: EXPORT DATA
════════════════════════════════════════════════════════════ */
async function initExport() {
  await updateExportBadge();
}

async function updateExportBadge() {
  try {
    const scope = document.getElementById('export-scope')?.value || 'All';
    const stats = await apiFetch('/api/stats');
    let count = stats.total;
    if (scope === 'Computer Science') count = stats.computerScience;
    else if (scope === 'Mathematics') count = stats.mathematics;
    else if (scope === 'Physics')     count = stats.physics;
    document.getElementById('export-ready-badge').textContent = `${count} student${count !== 1 ? 's' : ''} ready`;
  } catch {
    /* non-fatal */
  }
}

async function doExport() {
  const scope      = document.getElementById('export-scope')?.value      || 'All';
  const dateFmt    = document.getElementById('export-date-fmt')?.value   || 'MMM DD, YYYY';
  const summary    = document.getElementById('export-summary')?.checked  || false;
  const freeze     = document.getElementById('export-freeze')?.checked   || false;

  const params = new URLSearchParams({
    subject:        scope,
    dateFormat:     dateFmt,
    includeSummary: summary,
    freezeHeader:   freeze,
  });

  try {
    const response = await fetch(`/api/export?${params}`);
    if (!response.ok) throw new Error('Export failed');
    const blob = await response.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = 'StudentHub_Records.xlsx';
    a.click();
    URL.revokeObjectURL(url);
    toast('Excel file downloaded successfully!', 'success');
  } catch (e) {
    toast('Export failed: ' + e.message, 'error');
  }
}

/* Quick export from other pages */
async function triggerExport() {
  const params = new URLSearchParams({
    subject:        'All',
    dateFormat:     'MMM DD, YYYY',
    includeSummary: true,
    freezeHeader:   true,
  });
  try {
    const response = await fetch(`/api/export?${params}`);
    if (!response.ok) throw new Error('Export failed');
    const blob = await response.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = 'StudentHub_Records.xlsx';
    a.click();
    URL.revokeObjectURL(url);
    toast('Excel file downloaded successfully!', 'success');
  } catch (e) {
    toast('Export failed: ' + e.message, 'error');
  }
}

/* ═══════════════════════════════════════════════════════════
   PAGE: SETTINGS
════════════════════════════════════════════════════════════ */
async function initSettings() {
  try {
    const settings = await apiFetch('/api/settings');
    state.settings = settings;
    const termEl   = document.getElementById('settings-term');
    const prefixEl = document.getElementById('settings-prefix');
    if (termEl && settings.academic_term)  termEl.value   = settings.academic_term;
    if (prefixEl && settings.id_prefix)    prefixEl.value = settings.id_prefix;
  } catch { /* non-fatal */ }
}

async function saveSettings() {
  const term   = document.getElementById('settings-term')?.value;
  const prefix = document.getElementById('settings-prefix')?.value;
  try {
    const settings = await apiFetch('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ academic_term: term, id_prefix: prefix }),
    });
    state.settings = settings;
    document.getElementById('sidebar-semester').textContent = settings.academic_term || '';
    toast('Settings saved successfully!', 'success');
  } catch (e) {
    toast('Failed to save settings: ' + e.message, 'error');
  }
}

/* ═══════════════════════════════════════════════════════════
   EDIT MODAL
════════════════════════════════════════════════════════════ */
async function openEditModal(id) {
  try {
    const student = await apiFetch(`/api/students/${id}`);
    document.getElementById('edit-id').value      = student.id;
    document.getElementById('edit-name').value    = student.name;
    document.getElementById('edit-dob').value     = student.dob;
    document.getElementById('edit-subject').value = student.subject;
    clearErrors('edit-name-err','edit-dob-err','edit-subject-err');
    document.getElementById('edit-modal').style.display = 'flex';
  } catch (e) {
    toast('Failed to load student: ' + e.message, 'error');
  }
}

function closeEditModal() {
  document.getElementById('edit-modal').style.display = 'none';
}

/* ═══════════════════════════════════════════════════════════
   DELETE MODAL
════════════════════════════════════════════════════════════ */
function openDeleteModal(id, name) {
  state.deleteId = id;
  document.getElementById('delete-student-name').textContent = name;
  document.getElementById('delete-modal').style.display = 'flex';
}

function closeDeleteModal() {
  state.deleteId = null;
  document.getElementById('delete-modal').style.display = 'none';
}

async function confirmDelete() {
  if (!state.deleteId) return;
  try {
    await apiFetch(`/api/students/${state.deleteId}`, { method: 'DELETE' });
    closeDeleteModal();
    toast('Student deleted successfully.', 'success');
    await refreshAllData();
  } catch (e) {
    toast('Delete failed: ' + e.message, 'error');
  }
}

/* ═══════════════════════════════════════════════════════════
   SORTING COLUMN HEADERS
════════════════════════════════════════════════════════════ */
function updateSortHeaders(tableKey) {
  const s = state[tableKey];
  document.querySelectorAll(`th[data-table="${tableKey}"]`).forEach(th => {
    th.classList.remove('sort-asc', 'sort-desc');
    if (th.dataset.col === s.sortCol) {
      th.classList.add(s.sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
    }
  });
}

function handleSortClick(th, tableKey) {
  const col = th.dataset.col;
  const s   = state[tableKey];
  if (s.sortCol === col) {
    s.sortDir = s.sortDir === 'asc' ? 'desc' : 'asc';
  } else {
    s.sortCol = col;
    s.sortDir = 'asc';
  }
  s.page = 1;
  if (tableKey === 'dash') renderDashTable();
  if (tableKey === 'rec')  renderRecordsTable();
}

/* ═══════════════════════════════════════════════════════════
   REFRESH ALL DATA (after add/edit/delete)
════════════════════════════════════════════════════════════ */
async function refreshAllData() {
  await Promise.allSettled([
    loadStats(),
    loadDashTable(),
    loadRecordsTable(),
    loadRecentRegistrations(),
  ]);
}

/* ═══════════════════════════════════════════════════════════
   GLOBAL SEARCH (topbar)
════════════════════════════════════════════════════════════ */
function handleGlobalSearch(value) {
  const activePage = document.querySelector('.nav-item.active')?.dataset.page;
  if (activePage === 'dashboard') {
    state.dash.search = value;
    state.dash.page   = 1;
    document.getElementById('dash-search').value = value;
    renderDashTable();
  } else if (activePage === 'student-records') {
    state.rec.search = value;
    state.rec.page   = 1;
    document.getElementById('rec-search').value = value;
    renderRecordsTable();
  }
}

/* ─────────────────────────────────────────────────────────
   ESCAPE HTML
───────────────────────────────────────────────────────── */
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ═══════════════════════════════════════════════════════════
   BOOT — wire up all event listeners
════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', async () => {

  /* ── Sidebar navigation ── */
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      navigateTo(item.dataset.page);
    });
  });

  /* ── Dashboard add-student form ── */
  document.getElementById('dash-add-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (!validateStudentForm(
      'dash-name','dash-dob','dash-subject',
      'dash-name-err','dash-dob-err','dash-subject-err')) return;

    try {
      await apiFetch('/api/students', {
        method: 'POST',
        body: JSON.stringify({
          name:    document.getElementById('dash-name').value.trim(),
          dob:     document.getElementById('dash-dob').value,
          subject: document.getElementById('dash-subject').value,
        }),
      });
      clearDashForm();
      toast('Student registered successfully!', 'success');
      await refreshAllData();
    } catch (e) {
      toast(e.message, 'error');
    }
  });

  /* ── Add Student page form ── */
  document.getElementById('add-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (!validateStudentForm(
      'add-name','add-dob','add-subject',
      'add-name-err','add-dob-err','add-subject-err')) return;

    try {
      await apiFetch('/api/students', {
        method: 'POST',
        body: JSON.stringify({
          name:    document.getElementById('add-name').value.trim(),
          dob:     document.getElementById('add-dob').value,
          subject: document.getElementById('add-subject').value,
        }),
      });
      clearAddForm();
      toast('Student registered successfully!', 'success');
      await refreshAllData();
    } catch (e) {
      toast(e.message, 'error');
    }
  });

  /* ── Edit modal form ── */
  document.getElementById('edit-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (!validateStudentForm(
      'edit-name','edit-dob','edit-subject',
      'edit-name-err','edit-dob-err','edit-subject-err')) return;

    const id = document.getElementById('edit-id').value;
    try {
      await apiFetch(`/api/students/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name:    document.getElementById('edit-name').value.trim(),
          dob:     document.getElementById('edit-dob').value,
          subject: document.getElementById('edit-subject').value,
        }),
      });
      closeEditModal();
      toast('Student updated successfully!', 'success');
      await refreshAllData();
    } catch (e) {
      toast(e.message, 'error');
    }
  });

  /* ── Dashboard search & filter ── */
  document.getElementById('dash-search').addEventListener('input', e => {
    state.dash.search = e.target.value;
    state.dash.page   = 1;
    renderDashTable();
  });
  document.getElementById('dash-filter').addEventListener('change', e => {
    state.dash.subject = e.target.value;
    state.dash.page    = 1;
    renderDashTable();
  });

  /* ── Records search ── */
  document.getElementById('rec-search').addEventListener('input', e => {
    state.rec.search = e.target.value;
    state.rec.page   = 1;
    renderRecordsTable();
  });

  /* ── Records filter tabs ── */
  document.querySelectorAll('#rec-tabs .filter-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('#rec-tabs .filter-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      state.rec.subject = tab.dataset.subject;
      state.rec.page    = 1;
      renderRecordsTable();
    });
  });

  /* ── Sort columns ── */
  document.querySelectorAll('th.sortable').forEach(th => {
    th.addEventListener('click', () => handleSortClick(th, th.dataset.table));
  });

  /* ── Global search ── */
  document.getElementById('global-search').addEventListener('input', e => {
    handleGlobalSearch(e.target.value);
  });

  /* ── Close modals on overlay click ── */
  document.getElementById('edit-modal').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeEditModal();
  });
  document.getElementById('delete-modal').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeDeleteModal();
  });

  /* ── Load settings for sidebar semester label ── */
  try {
    const settings = await apiFetch('/api/settings');
    state.settings = settings;
    document.getElementById('sidebar-semester').textContent = settings.academic_term || '';
  } catch { /* non-fatal */ }

  /* ── Init first page ── */
  navigateTo('dashboard');
});

/* ═══════════════════════════════════════════════════════════
   ONEDRIVE INTEGRATION — Client-Side
════════════════════════════════════════════════════════════ */

// Colours matching the sidebar dot
const OD_COLOURS = {
  connected:      '#718A73',   // success green
  syncing:        '#A88F7A',   // accent
  error:          '#B65F55',   // error red
  failed:         '#B65F55',
  disconnected:   '#D8C5B5',   // muted
  not_configured: '#D8C5B5',
};

const OD_LABELS = {
  connected:      'OneDrive Connected',
  syncing:        'OneDrive Syncing',
  error:          'Sync Failed',
  failed:         'Sync Failed',
  disconnected:   'OneDrive Disconnected',
  not_configured: 'OneDrive: Not configured',
};

// ── Sidebar indicator update ──────────────────────────────
function updateSidebarOneDriveStatus(statusData) {
  const dot     = document.getElementById('od-sidebar-dot');
  const label   = document.getElementById('od-sidebar-label');
  const sub     = document.getElementById('od-sidebar-sub');
  const badge   = document.getElementById('od-pending-badge');

  const key = statusData?.status || 'disconnected';
  if (dot)   dot.style.background = OD_COLOURS[key] || OD_COLOURS.disconnected;
  if (label) label.textContent    = OD_LABELS[key]  || 'OneDrive';

  if (statusData?.connected) {
    if (sub) sub.textContent = statusData.workbookName || 'Workbook linked';
  } else if (key === 'not_configured') {
    if (sub) sub.textContent = 'Fill in .env to enable';
  } else {
    if (sub) sub.textContent = 'Not connected';
  }

  const pending = statusData?.pendingCount || 0;
  if (badge) {
    badge.textContent    = pending;
    badge.style.display  = pending > 0 ? '' : 'none';
  }
}

// ── Settings page: load OneDrive status ───────────────────
async function loadOneDriveStatus() {
  const pill    = document.getElementById('od-status-pill');
  const account = document.getElementById('od-info-account');
  const wb      = document.getElementById('od-info-workbook');
  const stat    = document.getElementById('od-info-status');
  const pending = document.getElementById('od-info-pending');
  const notice  = document.getElementById('od-not-configured-notice');
  const connBtn = document.getElementById('od-connect-btn');
  const discBtn = document.getElementById('od-disconnect-btn');

  if (!pill) return;   // settings page not rendered yet

  try {
    const data = await apiFetch('/api/onedrive/status');

    updateSidebarOneDriveStatus(data);

    // Not configured state
    if (!data.configured) {
      pill.className  = 'od-status-pill disconnected';
      pill.querySelector('#od-pill-label').textContent = 'Not configured';
      if (notice)  notice.style.display  = '';
      if (connBtn) connBtn.style.display = 'none';
      if (account) account.textContent   = '—';
      if (wb)      wb.textContent        = '—';
      if (stat)    stat.textContent      = 'Azure credentials not set in .env';
      if (pending) pending.textContent   = '—';
      return;
    }

    if (notice) notice.style.display = 'none';

    if (data.connected) {
      pill.className = 'od-status-pill connected';
      pill.querySelector('#od-pill-label').textContent = 'Connected';
      if (connBtn) connBtn.textContent = '↻ Reconnect';
      if (discBtn) discBtn.style.display = '';
      if (account) account.textContent = data.userEmail || data.userName || '—';
      if (wb)      wb.textContent      = data.workbookName || '—';
      if (stat)    stat.innerHTML      = '<span style="color:var(--success)">● Connected</span>';
      if (pending) pending.textContent = `${data.pendingCount || 0} record(s) awaiting sync`;
    } else {
      pill.className = 'od-status-pill error';
      pill.querySelector('#od-pill-label').textContent = 'Disconnected';
      if (connBtn) connBtn.textContent = 'Connect Microsoft Account';
      if (discBtn) discBtn.style.display = 'none';
      if (account) account.textContent = '—';
      if (wb)      wb.textContent      = '—';
      if (stat)    stat.innerHTML      = `<span style="color:var(--error)">● ${data.message || 'Not connected'}</span>`;
      if (pending) pending.textContent = `${data.pendingCount || 0} record(s) awaiting sync`;
    }
  } catch (err) {
    if (pill) {
      pill.className = 'od-status-pill error';
      pill.querySelector('#od-pill-label').textContent = 'Error';
    }
  }
}

// ── Test connection ───────────────────────────────────────
async function testOneDriveConnection() {
  const resultBox = document.getElementById('od-test-result');
  if (resultBox) {
    resultBox.style.display = '';
    resultBox.className     = 'od-test-result';
    resultBox.textContent   = 'Testing connection…';
  }

  try {
    const result = await apiFetch('/api/onedrive/test-connection', { method: 'POST' });
    if (resultBox) {
      resultBox.className   = `od-test-result ${result.success ? 'success' : 'error'}`;
      if (result.success) {
        resultBox.innerHTML =
          `✅ ${result.message}<br>` +
          `Worksheets: ${(result.worksheets || []).join(', ') || 'none'}<br>` +
          `Tables: ${(result.tables || []).join(', ') || 'none'}`;
      } else {
        resultBox.textContent = `❌ ${result.message}`;
      }
    }
    toast(result.success ? 'Connection test passed!' : result.message, result.success ? 'success' : 'error');
    await loadOneDriveStatus();
  } catch (err) {
    if (resultBox) {
      resultBox.className   = 'od-test-result error';
      resultBox.textContent = `❌ ${err.message}`;
    }
    toast(err.message, 'error');
  }
}

// ── Sync pending records ──────────────────────────────────
async function syncPendingRecords() {
  const btn = document.getElementById('od-sync-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Syncing…'; }

  try {
    const result = await apiFetch('/api/onedrive/sync-pending', { method: 'POST' });
    toast(result.message, result.success ? 'success' : 'error');
    await loadOneDriveStatus();
    await loadStats();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-.01-5"/></svg> Sync Pending Records`;
    }
  }
}

// ── Disconnect ────────────────────────────────────────────
async function disconnectOneDrive() {
  if (!confirm('Disconnect your Microsoft account? Pending records will not be synced until you reconnect.')) return;
  try {
    await apiFetch('/api/onedrive/disconnect', { method: 'POST' });
    toast('Disconnected from Microsoft account.', 'success');
    await loadOneDriveStatus();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ── Poll sidebar indicator every 30s ─────────────────────
async function pollOneDriveStatus() {
  try {
    const data = await apiFetch('/api/onedrive/status');
    updateSidebarOneDriveStatus(data);
  } catch { /* non-fatal */ }
}

// ── Patch initSettings to also load OneDrive status ──────
const _originalInitSettings = typeof initSettings === 'function' ? initSettings : null;
// Redefine initSettings to include OD status load
// (original is defined in the main script block above)
async function initSettings() {
  // Load SQLite settings
  try {
    const settings = await apiFetch('/api/settings');
    state.settings = settings;
    const termEl   = document.getElementById('settings-term');
    const prefixEl = document.getElementById('settings-prefix');
    if (termEl && settings.academic_term)  termEl.value   = settings.academic_term;
    if (prefixEl && settings.id_prefix)    prefixEl.value = settings.id_prefix;
  } catch { /* non-fatal */ }

  // Load OneDrive status
  await loadOneDriveStatus();
}

// ── Boot: start sidebar poll ──────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Initial sidebar status check
  pollOneDriveStatus();
  // Poll every 30 seconds
  setInterval(pollOneDriveStatus, 30_000);
});
