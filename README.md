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
[![Google Sheets](https://img.shields.io/badge/Google%20Sheets-34A853?style=for-the-badge&logo=googlesheets&logoColor=white)](https://sheets.google.com)

<br/>

[![Status](https://img.shields.io/badge/Status-Active-718A73?style=for-the-badge)](https://github.com/Shrezzzzz/Student-Details-Form)
[![GitHub repo](https://img.shields.io/badge/GitHub-Student--Details--Form-39332F?style=for-the-badge&logo=github)](https://github.com/Shrezzzzz/Student-Details-Form)

<br/>

> A full-stack academic administration dashboard built with Node.js, Express, Google Sheets (via Google Apps Script), and Vanilla JavaScript — wrapped in a refined light nude design system.

</div>

---

## 📋 Table of Contents

- [Project Overview & Features](#-project-overview--features)
- [Technology Stack](#-technology-stack)
- [Google Sheets & Apps Script Architecture](#-google-sheets--apps-script-architecture)
- [Google Sheets Storage Explanation](#-google-sheets-storage-explanation)
- [Google Apps Script Setup Guide](#-google-apps-script-setup-guide)
- [Installation & Environment Setup](#-installation--environment-setup)
- [Localhost Execution Instructions](#-localhost-execution-instructions)
- [Example Student Registration Workflow](#-example-student-registration-workflow)
- [CRUD Operations & Export Functionality](#-crud-operations--export-functionality)
- [Preserving Existing Student Records](#-preserving-existing-student-records)
- [API Reference](#-api-reference)
- [GitHub Repository & Credits](#-github-repository--credits)

---

## 🌟 Project Overview & Features

**StudentHub** is a full-stack academic student management dashboard. It connects a Node.js + Express backend to a **Google Sheet** (`StudentsTable`) through a free **Google Apps Script Web App** — working seamlessly with any personal Gmail account (`@gmail.com`) without Azure App Registration, Microsoft 365 Work/School licensing, SQLite, or `localStorage`.

### Key Features

- **Dashboard**: Live department and total student statistics computed directly from Google Sheets records, quick registration form, searchable & sortable records table, subject filter, and pagination (6 rows per page).
- **Add Student**: Dedicated registration form with client + backend input validation, automatic sequential `StudentID` generation (`STU-1001`, `STU-1002`, …), and a Recent Registrations panel showing the latest 3 records from Google Sheets.
- **Student Records**: Full directory with department filter tabs (`All`, `Computer Science`, `Mathematics`, `Physics`), real-time search by `StudentName` or `StudentID`, column sorting, inline edit modal, delete confirmation modal, and pagination (8 rows per page).
- **Export Data**: Formatted `.xlsx` report downloads powered by **ExcelJS**, supporting department scope filtering, date format selection (`MMM DD, YYYY`, `DD/MM/YYYY`, `YYYY-MM-DD`), optional Department Summary worksheet, frozen headers, and alternating nude row styling.
- **Settings**: Academic term and `StudentID` prefix preferences plus a **Google Sheets via Apps Script** status and connection-test panel (without exposing the Web App URL or secret to the browser).

---

## 🛠 Technology Stack

| Layer | Technology | Role |
|---|---|---|
| **Frontend** | HTML5, CSS3 (Custom Properties), Vanilla JavaScript | Five-page SPA (`public/`) with light nude theme (`#F7F3EF`, `#FFFEFC`, `#A88F7A`) |
| **Backend** | Node.js, Express.js 4 | REST API, strict input validation, error/timeout handling, static serving |
| **Integration** | Google Apps Script Web App (`axios`) | Free HTTPS intermediary between Express and Google Sheets (personal Gmail compatible) |
| **Permanent Storage** | Google Sheets (`StudentsTable`) | Authoritative cloud spreadsheet storage |
| **Report Export** | ExcelJS | Formatted `.xlsx` workbook generation |
| **Configuration** | `dotenv` | Backend-only environment variable management |

---

## 🏗 Google Sheets & Apps Script Architecture

```mermaid
flowchart LR
    Browser["Browser SPA (public/)"] -->|REST JSON /api/*| Express["Express Backend (server.js)"]
    Express -->|HTTPS POST + secret| GAS["Google Apps Script Web App (Code.gs)"]
    GAS -->|SpreadsheetApp + LockService| Sheets[("Google Sheet: StudentsTable")]
```

1. **Browser → Express**: The frontend communicates exclusively with Express `/api/*` endpoints. Neither `GOOGLE_APPS_SCRIPT_URL` nor `GOOGLE_APPS_SCRIPT_SECRET` is ever sent to or embedded in frontend JavaScript or HTML.
2. **Express → Apps Script**: `googleSheets.js` sends HTTPS `POST` requests with JSON payloads (`action`: `list`, `add`, `update`, `delete`, and `secret` in the JSON body), enforcing a `15000ms` timeout and sanitized error handling.
3. **Apps Script → Google Sheets**: `google-apps-script/Code.gs` validates `payload.secret`, acquires a `LockService` write lock for concurrency safety, and reads/writes rows in the `StudentsTable` tab.
4. **Live Statistics**: `/api/stats`, `/api/recent`, `/api/students`, and `/api/export` read live rows directly from Google Sheets so counts, search, and filters always match your sheet.

---

## 📊 Google Sheets Storage Explanation

StudentHub stores all records in a sheet tab named **`StudentsTable`** with these four columns:

- `StudentID` — Unique identifier (e.g., `STU-1001`)
- `StudentName` — Full student name
- `DateOfBirth` — Stored as `YYYY-MM-DD` (backend normalizes ISO timestamps, `DD/MM/YYYY`, and spreadsheet serial dates)
- `Subject` — `Computer Science`, `Mathematics`, or `Physics`

> If the `StudentsTable` tab does not exist yet in your Google Sheet, `google-apps-script/Code.gs` automatically creates it with the bold header row on the first request.

---

## ⚡ Google Apps Script Setup Guide (Free with Gmail)

### Step 1: Create or Open Your Google Sheet
1. Go to [sheets.google.com](https://sheets.google.com) signed into your Gmail account.
2. Create a new blank spreadsheet (or open an existing one) and name it **StudentHub Records**.
3. Rename the bottom sheet tab to `StudentsTable` (optional — `Code.gs` also creates it automatically if missing).

### Step 2: Paste `Code.gs`
1. In Google Sheets, open **Extensions → Apps Script**.
2. Delete any starter code in `Code.gs` and paste the full contents of [`google-apps-script/Code.gs`](google-apps-script/Code.gs).
3. Replace `'REPLACE_WITH_YOUR_SHARED_SECRET'` on line 19 with a strong secret string (for example: `studenthub-secret-2026`).
4. Click **Save** (`Cmd + S` / `Ctrl + S`).

### Step 3: Deploy as a Web App
1. Click **Deploy → New deployment**.
2. Click the gear icon next to **Select type** and choose **Web app**.
3. Configure:
   - **Description:** `StudentHub API`
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
4. Click **Deploy** → **Authorize access** → choose your Google account → click **Advanced → Go to ... (unsafe) → Allow** (required for your own unverified personal Apps Script).
5. Copy the **Web app URL** (it ends in `/exec`).

---

## 🚀 Installation & Environment Setup

### Prerequisites
- **Node.js** 18+ (`node --version`)
- **npm** 9+ (`npm --version`)

### Install Dependencies & Configure `.env`

```bash
# 1. Clone the repository
git clone https://github.com/Shrezzzzz/Student-Details-Form.git
cd Student-Details-Form

# 2. Install Node.js dependencies
npm install

# 3. Create your local .env from the template (if not present)
cp .env.example .env
```

Update `.env` (never commit `.env` to Git):

```env
PORT=3000
GOOGLE_APPS_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
GOOGLE_APPS_SCRIPT_SECRET=studenthub-secret-2026
```

---

## 💻 Localhost Execution Instructions

```bash
# Start the Express server
npm start
```

1. Open [http://localhost:3000](http://localhost:3000) in your browser.
2. Go to **Settings → Google Sheets via Apps Script**.
3. Click **Test Connection** to confirm Express can reach your Apps Script Web App and read `StudentsTable`.

---

## 📝 Example Student Registration Workflow

1. On the **Dashboard** (or **Add Student** page), enter:
   - **Student Name:** `Maya Lin`
   - **Date of Birth:** `2004-03-14`
   - **Subject:** `Computer Science`
2. Click **Add Student**.
3. Client-side validation checks required fields and past date of birth, then sends `POST /api/students`.
4. Express validates all inputs, reads `StudentsTable` via Apps Script to determine the next unique `StudentID` (e.g., `STU-1005`), and sends `{ action: "add", StudentID, StudentName, DateOfBirth, Subject, secret }` to Apps Script.
5. `Code.gs` appends the row to `StudentsTable` in your Google Sheet.
6. The UI shows a confirmation toast, reloads the table, and refreshes all four dashboard statistic cards from live Google Sheets data.

---

## 🔄 CRUD Operations & Export Functionality

| Operation | Apps Script Action | API Endpoint | Behaviour |
|---|---|---|---|
| **Create (Add)** | `add` | `POST /api/students` | Validates inputs, assigns unique `StudentID` (or checks uniqueness with `409` if supplied), appends row to `StudentsTable` |
| **Read (List / One)** | `list` | `GET /api/students`, `GET /api/students/:studentId` | Fetches live rows from `StudentsTable`, normalizes dates, supports `?search=` and `?subject=` |
| **Update** | `update` | `PUT /api/students/:studentId` | Validates inputs, verifies `StudentID` exists, updates `StudentName`, `DateOfBirth`, `Subject` in `StudentsTable` |
| **Delete** | `delete` | `DELETE /api/students/:studentId` | Verifies `StudentID` exists and deletes the matching row from `StudentsTable` |
| **Export** | `list` | `GET /api/export` | Builds a styled `.xlsx` report via ExcelJS (`?subject=`, `?dateFormat=`, `?includeSummary=`, `?freezeHeader=`) |

---

## 💾 Preserving Existing Student Records

Previously recorded students (`STU-1001` through `STU-1004`) are preserved in `migration-data.json`.

Once `.env` is configured and your Apps Script Web App is deployed, run:

```bash
npm run import-records
```

This script reads `StudentsTable` first and inserts only any `StudentID` from `migration-data.json` that is not already present, ensuring existing Google Sheet rows are preserved.

---

## 🔌 API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Server health and Google Apps Script configuration flag |
| `GET` | `/api/google-sheets/status` | Live Google Sheets & `StudentsTable` connection status (no secrets returned) |
| `POST` | `/api/google-sheets/test-connection` | Trigger a live connection check against `StudentsTable` |
| `GET` | `/api/students` | List all students from Google Sheets (`?search=` `?subject=`) |
| `GET` | `/api/students/:studentId` | Get a single student by `StudentID` |
| `POST` | `/api/students` | Validate and add a new student to `StudentsTable` |
| `PUT` | `/api/students/:studentId` | Validate and update an existing student by `StudentID` |
| `DELETE` | `/api/students/:studentId` | Delete a student by `StudentID` |
| `GET` | `/api/stats` | Dashboard totals and per-subject counts from live Google Sheets rows |
| `GET` | `/api/recent` | Latest 3 student registrations from Google Sheets |
| `GET` | `/api/export` | Download formatted `.xlsx` workbook via ExcelJS |
| `GET` | `/api/settings` | Retrieve active academic term and `StudentID` prefix |
| `PUT` | `/api/settings` | Update active academic term and `StudentID` prefix |

---

## 🔗 GitHub Repository & Credits

- **GitHub Repository:** [https://github.com/Shrezzzzz/Student-Details-Form](https://github.com/Shrezzzzz/Student-Details-Form)
- **Author:** [Shreya (@Shrezzzzz)](https://github.com/Shrezzzzz)

### Acknowledgements & Credits
- **AWS Kiro** — development assistance and architecture workflow support.
- **Stitch AI** — UI design and light nude visual system inspiration.
- **ChatGPT** — prompt engineering and iterative specification refinement.
