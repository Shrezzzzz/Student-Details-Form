<div align="center">

# 🎓 StudentHub

### *From student registration to organised records.*
### *Making student data management simple, elegant and efficient.*

<br/>

[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com)
[![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org)

<br/>

[![Status](https://img.shields.io/badge/Status-Active-718A73?style=for-the-badge)](https://github.com/Shrezzzzz/Student-Details-Form)
[![License](https://img.shields.io/badge/License-MIT-A88F7A?style=for-the-badge)](LICENSE)
[![GitHub repo](https://img.shields.io/badge/GitHub-Student--Details--Form-39332F?style=for-the-badge&logo=github)](https://github.com/Shrezzzzz/Student-Details-Form)

<br/>

> A full-stack academic administration dashboard built with Node.js, Express, SQLite and Vanilla JavaScript — wrapped in a refined light nude design system.

</div>

---

## 📋 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Screenshots](#-screenshots)
- [Tech Stack](#-tech-stack)
- [How It Works](#-how-it-works)
- [Project Structure](#-project-structure)
- [Installation & Setup](#-installation--setup)
- [Usage Guide](#-usage-guide)
- [API Reference](#-api-reference)
- [What's Next](#-whats-next)
- [Learning Outcomes](#-learning-outcomes)
- [Author](#-author)

---

## 🌟 Overview

**StudentHub** is a complete, full-stack student management system designed for academic administrators. It started as a simple HTML form for collecting student details and evolved into a fully featured administration dashboard with a persistent SQLite database, a REST API backend, Excel export, and a polished four-page single-page application.

| What it solves | How |
|---|---|
| Scattered student records | Central SQLite database with automatic ID generation |
| Manual data entry errors | Real-time inline validation on every form field |
| Difficulty finding students | Live search + subject filter tabs + sortable columns |
| Exporting records for reports | One-click ExcelJS export with formatting and summary sheet |
| Clunky admin interfaces | Premium light nude SPA that feels like a real product |

---

## ✨ Features

### 🏠 Dashboard
- **Live statistics** — four animated cards show total students and per-department counts, all queried directly from SQLite
- **Quick registration form** — add a student without leaving the dashboard; validates all fields inline before submitting
- **Searchable records table** — search by name or Student ID, filter by subject, sortable columns, paginated results (6 per page)
- **Empty-state handling** — shows a friendly message with a Reset Filters button when no records match

### ➕ Add Student
- **Full registration form** — dedicated page with Student Name, Date of Birth, and Subject dropdown
- **Auto-generated Student IDs** — sequential IDs in the format `STU-1001`, `STU-1002`, … assigned automatically on save; prefix is configurable in Settings
- **Inline error messages** — each field validates independently with descriptive error text beneath the input
- **Recent Registrations panel** — right-hand sidebar shows the three most recently added students with their ID and subject badge, refreshing automatically after each save
- **Enrollment Note** — informational card explaining where data is persisted

### 📋 Student Records
- **Subject filter tabs** — All / Computer Science / Mathematics / Physics, each showing a live count
- **Column sorting** — click any column header to sort ascending or descending
- **Search** — searches across both name and Student ID simultaneously
- **Edit student** — pencil icon opens a pre-filled modal; changes are saved to SQLite instantly
- **Delete student** — bin icon opens a confirmation modal before any deletion occurs
- **Pagination** — 8 records per page with Previous / Next controls and a "Showing X–Y of N students" label

### 📤 Export Data
- **ExcelJS-powered export** — generates a real `.xlsx` workbook, not a CSV
- **Department scope filter** — export all departments or a single one
- **Date format selector** — MMM DD YYYY / DD/MM/YYYY / YYYY-MM-DD
- **Optional department summary sheet** — second worksheet with count and percentage breakdown by department
- **Freeze & auto-fit** — optionally freeze the header row and auto-size all columns
- **Alternating row colours** — the exported spreadsheet is formatted with the same nude palette

### ⚙️ Settings
- **Active Academic Term** — select Fall / Spring / Summer semester; value persists to SQLite and updates the sidebar label
- **Student ID Prefix** — change `STU-` to any prefix; new registrations pick it up immediately
- **SQLite database status card** — displays connection health
- **Microsoft Excel Online section** — UI panel for connecting a Microsoft account and syncing records to an existing OneDrive workbook via Microsoft Graph API (requires Azure App Registration)

### 🎨 Design System
- **Light nude palette** — `#F7F3EF` background, `#FFFEFC` cards, `#A88F7A` accent, cohesive across every element
- **Inter font** — loaded from Google Fonts
- **Responsive layout** — collapses sidebar to icons on tablet, single-column on mobile
- **Toast notifications** — green/red slide-up toasts for every user action
- **Consistent iconography** — inline SVG icons, no external icon library required

---

## 📸 Screenshots

> **To add screenshots:** take a screenshot of the running app, save it inside the `screenshots/` folder, and the images will appear here automatically.

```
screenshots/
├── dashboard.png          ← Dashboard with stats cards and table
├── add-student.png        ← Registration form + recent panel
├── student-records.png    ← Full records page with filter tabs
└── export-settings.png    ← Export and settings page
```

| Dashboard | Add Student |
|---|---|
| ![Dashboard](screenshots/dashboard.png) | ![Add Student](screenshots/add-student.png) |

| Student Records | Export & Settings |
|---|---|
| ![Records](screenshots/student-records.png) | ![Export](screenshots/export-settings.png) |

*Screenshots will render once images are placed in the `screenshots/` folder.*

---

## 🛠 Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | HTML5 | Page structure and SPA sections |
| **Frontend** | CSS3 (custom properties) | Full light nude design system |
| **Frontend** | Vanilla JavaScript (ES2020) | Navigation, fetch, tables, pagination, modals |
| **Backend** | Node.js | Server runtime |
| **Backend** | Express.js 4 | REST API and static file serving |
| **Database** | SQLite 3 | Persistent local student and settings storage |
| **ORM** | better-sqlite3 | Synchronous, fast SQLite driver for Node |
| **Export** | ExcelJS | Formatted `.xlsx` workbook generation |
| **Auth** | @azure/msal-node | Microsoft OAuth2 for OneDrive integration |
| **HTTP** | axios | Graph API requests |
| **Config** | dotenv | Environment variable management |

---

## ⚙️ How It Works

```mermaid
flowchart TD
    A([User opens http://localhost:3000]) --> B[Express serves public/index.html]
    B --> C{User action}

    C --> D[Register student]
    D --> D1[Client validates form]
    D1 -->|Invalid| D2[Show inline errors]
    D1 -->|Valid| D3[POST /api/students]
    D3 --> D4[Generate STU-XXXX ID]
    D4 --> D5[(SQLite students.db)]
    D5 --> D6[Return student JSON]
    D6 --> D7[Toast: Student registered]
    D6 --> D8{OneDrive configured?}
    D8 -->|Yes| D9[Append row via Graph API]
    D8 -->|No| D10[Marked as pending sync]

    C --> E[View / search records]
    E --> E1[GET /api/students]
    E1 --> D5
    D5 --> E2[Filter + sort + paginate client-side]

    C --> F[Export to Excel]
    F --> F1[GET /api/export with options]
    F1 --> D5
    D5 --> F2[ExcelJS builds .xlsx]
    F2 --> F3[Browser downloads file]

    C --> G[Edit / Delete student]
    G --> G1[PUT or DELETE /api/students/:id]
    G1 --> D5
    D5 --> G2[Sync update/delete to OneDrive]
```

### Registration Flow

1. User fills in **Student Name**, **Date of Birth**, and **Subject** on any registration form
2. JavaScript validates each field on submit — empty fields and future dates are rejected with inline messages
3. A `POST /api/students` request is sent to the Express server
4. The server generates the next sequential Student ID, inserts the record into SQLite, and returns the saved object
5. The client clears the form, shows a success toast, and refreshes the stats cards and all tables
6. In the background, the server asynchronously attempts to append the row to the OneDrive workbook if connected

### Data Persistence

- All student records are stored in `database/students.db` using SQLite
- The `students` table holds: `id`, `student_id`, `name`, `dob`, `subject`, `created_at`, `sync_status`, `excel_row_id`
- The `settings` table holds: `academic_term`, `id_prefix`, `id_counter`
- Data survives server restarts; no localStorage dependency

---

## 📁 Project Structure

```
Student-Details-Form/
│
├── public/                     ← Served to the browser
│   ├── index.html              ← Full 4-page SPA (Dashboard, Add Student,
│   │                              Student Records, Export Data, Settings)
│   ├── style.css               ← Complete light nude design system (~1300 lines)
│   ├── script.js               ← All client logic: navigation, CRUD,
│   │                              search, sort, pagination, modals, OneDrive UI
│   └── assets/                 ← Static assets (images, icons)
│
├── database/
│   └── students.db             ← SQLite database (git-ignored)
│
├── screenshots/                ← README screenshot gallery (place PNGs here)
│
├── server.js                   ← Express server: all REST endpoints,
│                                  SQLite queries, ExcelJS export
├── onedrive.js                 ← Microsoft Graph API client:
│                                  MSAL auth, workbook inspection,
│                                  append / update / delete rows
│
├── package.json                ← Dependencies and npm scripts
├── .env.example                ← Environment variable template (safe to commit)
├── .gitignore                  ← Excludes node_modules, .env, .db, logs
└── README.md                   ← This file
```

> **Note:** The root-level `index.html`, `script.js`, and `style.css` are the original prototype files preserved from the first commit. The production application lives entirely inside `public/`.

---

## 🚀 Installation & Setup

### Prerequisites

| Requirement | Minimum version | Check |
|---|---|---|
| Node.js | 18.x | `node --version` |
| npm | 9.x | `npm --version` |
| Git | any | `git --version` |

### Clone and Run

```bash
# 1. Clone the repository
git clone https://github.com/Shrezzzzz/Student-Details-Form.git

# 2. Navigate into the project
cd Student-Details-Form

# 3. Install dependencies
npm install

# 4. Copy the environment template
cp .env.example .env
# (Edit .env if you want OneDrive sync — see below)

# 5. Start the server
npm start

# 6. Open in your browser
# http://localhost:3000
```

The SQLite database is created automatically on first start — no setup required.

### OneDrive Integration (Optional)

To enable automatic sync to your OneDrive Excel workbook:

1. Register an application at [portal.azure.com](https://portal.azure.com) → **App registrations**
2. Add a redirect URI: `http://localhost:3000/api/onedrive/callback`
3. Create a client secret under **Certificates & secrets**
4. Add delegated permissions: `Files.ReadWrite` and `User.Read`
5. Fill in your `.env` file:

```env
AZURE_CLIENT_ID=your-client-id
AZURE_TENANT_ID=your-tenant-id
AZURE_CLIENT_SECRET=your-client-secret
AZURE_REDIRECT_URI=http://localhost:3000/api/onedrive/callback
ONEDRIVE_SHARE_URL=your-onedrive-sharing-link
```

6. Restart the server, go to **Settings → Microsoft Excel Online Integration**, and click **Connect Microsoft Account**

---

## 📖 Usage Guide

### Registering a Student

1. Open `http://localhost:3000`
2. On the **Dashboard**, locate the **Add Student** card
3. Enter:
   - **Student Name** — full name (required)
   - **Date of Birth** — use the date picker; future dates are rejected
   - **Subject** — Computer Science, Mathematics, or Physics
4. Click **Add Student**
5. The student appears instantly in the table below, and the stats cards update

### Searching and Filtering Records

- Type in the **Search** box to filter by name or Student ID in real time
- Use the **Subject** dropdown (Dashboard) or **filter tabs** (Student Records page) to show one department
- Click any column header to sort; click again to reverse
- Use **Previous / Next** to page through results

### Editing a Student

1. Navigate to **Student Records**
2. Click the ✏️ pencil icon on any row
3. Update the name, date of birth, or subject in the modal
4. Click **Save Changes** — the table refreshes immediately

### Deleting a Student

1. Click the 🗑️ bin icon on any row
2. Confirm in the dialog — the record is permanently removed

### Exporting to Excel

1. Navigate to **Export Data**
2. Choose the **Department Scope** and **Date Format**
3. Tick the checkboxes for a summary sheet and/or frozen headers
4. Click **Export to Excel** — `StudentHub_Records.xlsx` downloads automatically

### Saving Settings

1. Navigate to **Settings**
2. Change the **Active Academic Term** or **Student ID Prefix**
3. Click **Save Settings** — the sidebar semester label updates live

---

## 🔌 API Reference

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/students` | Register a new student |
| `GET` | `/api/students` | List all students (`?search=` `?subject=`) |
| `GET` | `/api/students/:id` | Get one student by database ID |
| `PUT` | `/api/students/:id` | Update a student's details |
| `DELETE` | `/api/students/:id` | Delete a student |
| `GET` | `/api/stats` | Dashboard statistics (totals + pending syncs) |
| `GET` | `/api/recent` | Latest 3 registrations |
| `GET` | `/api/export` | Download `.xlsx` file (`?subject=` `?dateFormat=` `?includeSummary=` `?freezeHeader=`) |
| `GET` | `/api/settings` | Retrieve app settings |
| `PUT` | `/api/settings` | Update app settings |
| `GET` | `/api/onedrive/status` | OneDrive connection status |
| `GET` | `/api/onedrive/connect` | Start Microsoft OAuth2 flow |
| `GET` | `/api/onedrive/callback` | OAuth2 redirect handler |
| `POST` | `/api/onedrive/test-connection` | Test workbook access |
| `POST` | `/api/onedrive/sync-pending` | Retry all failed / pending syncs |

---

## 🔭 What's Next?

These features are **planned** and not yet implemented:

- [ ] **Student profile pages** — dedicated view per student with attendance and grade history
- [ ] **Advanced analytics** — enrolment trends chart, subject popularity over time
- [ ] **Authentication & roles** — login system with admin and read-only roles
- [ ] **Cloud database** — migrate from local SQLite to PostgreSQL or PlanetScale for multi-user access
- [ ] **CSV import** — bulk upload students from a spreadsheet
- [ ] **PDF export** — generate formatted student report cards
- [ ] **Email notifications** — notify students or administrators on key events
- [ ] **Dark mode** — toggle between the light nude theme and a complementary dark palette
- [ ] **Academic year management** — archive and restore cohorts by year

---

## 🧠 Learning Outcomes

This project demonstrates a broad range of web development concepts:

| Concept | Where it appears |
|---|---|
| **HTML5 semantic structure** | `public/index.html` — forms, tables, sections, modals |
| **CSS custom properties** | `public/style.css` — full design token system |
| **CSS Grid & Flexbox** | Responsive layout, stats grid, two-column pages |
| **Vanilla JS DOM manipulation** | Dynamic table rendering, modal open/close, badge updates |
| **Event handling** | Form submit, input, click, change — all without frameworks |
| **Fetch API** | All client→server communication using `fetch()` |
| **Form validation** | Inline field-level errors before any server request |
| **SPA navigation** | Hash-free page switching by showing/hiding sections |
| **REST API design** | Express routes, HTTP verbs, status codes, JSON responses |
| **SQL database operations** | Parameterised INSERT / SELECT / UPDATE / DELETE |
| **Node.js backend** | Express server, middleware, file serving |
| **Excel generation** | ExcelJS workbook creation, styling, download headers |
| **OAuth2 / MSAL** | Delegated auth flow for Microsoft Graph API |
| **Environment variables** | `.env` + `dotenv` for secret management |
| **Git version control** | Commits, branches, remote push to GitHub |

---

## 👩‍💻 Author

<div align="center">

**Made with 💛 by Shreya**

[![GitHub](https://img.shields.io/badge/GitHub-Shrezzzzz-39332F?style=for-the-badge&logo=github)](https://github.com/Shrezzzzz)

</div>

---

<div align="center">

### ⭐ If you found this project useful, a star would mean the world!

**[🔗 View on GitHub](https://github.com/Shrezzzzz/Student-Details-Form)** · **[🐛 Report a Bug](https://github.com/Shrezzzzz/Student-Details-Form/issues)** · **[✨ Request a Feature](https://github.com/Shrezzzzz/Student-Details-Form/issues)**

<br/>

*StudentHub — built to learn, designed to impress.*

</div>
