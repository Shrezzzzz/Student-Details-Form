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
[![Power Automate](https://img.shields.io/badge/Power%20Automate-0066FF?style=for-the-badge&logo=microsoftpowerautomate&logoColor=white)](https://make.powerautomate.com)

<br/>

[![Status](https://img.shields.io/badge/Status-Active-718A73?style=for-the-badge)](https://github.com/Shrezzzzz/Student-Details-Form)
[![GitHub repo](https://img.shields.io/badge/GitHub-Student--Details--Form-39332F?style=for-the-badge&logo=github)](https://github.com/Shrezzzzz/Student-Details-Form)

<br/>

> A full-stack academic administration dashboard built with Node.js, Express, Microsoft Power Automate, Microsoft Excel Online, and Vanilla JavaScript — wrapped in a refined light nude design system.

</div>

---

## 📋 Table of Contents

- [Project Overview & Features](#-project-overview--features)
- [Technology Stack](#-technology-stack)
- [Power Automate & Excel Integration Architecture](#-power-automate--excel-integration-architecture)
- [Excel Storage Explanation](#-excel-storage-explanation)
- [Power Automate Setup Guide](#-power-automate-setup-guide)
- [Installation & Environment Setup](#-installation--environment-setup)
- [Localhost Execution Instructions](#-localhost-execution-instructions)
- [Example Student Registration Workflow](#-example-student-registration-workflow)
- [CRUD Operations & Export Functionality](#-crud-operations--export-functionality)
- [Preserving Existing Student Records](#-preserving-existing-student-records)
- [API Reference](#-api-reference)
- [GitHub Repository & Credits](#-github-repository--credits)

---

## 🌟 Project Overview & Features

**StudentHub** is a full-stack academic student management dashboard. It connects a Node.js + Express backend to an existing **OneDrive Microsoft Excel Online workbook** (`StudentsTable`) through **Microsoft Power Automate** — making Excel Online the sole permanent storage system with no local database fallback, no `localStorage` persistence, and no Azure App Registration required.

### Key Features

- **Dashboard**: Live department and total student statistics computed directly from Excel records, quick registration form, searchable & sortable records table, subject filter, and pagination (6 rows per page).
- **Add Student**: Dedicated registration form with client + backend input validation, automatic sequential `StudentID` generation (`STU-1001`, `STU-1002`, …), and a Recent Registrations panel showing the latest 3 records from Excel.
- **Student Records**: Full directory with department filter tabs (`All`, `Computer Science`, `Mathematics`, `Physics`), real-time search by `StudentName` or `StudentID`, column sorting, inline edit modal, delete confirmation modal, and pagination (8 rows per page).
- **Export Data**: Formatted `.xlsx` report downloads powered by **ExcelJS**, supporting department scope filtering, date format selection (`MMM DD, YYYY`, `DD/MM/YYYY`, `YYYY-MM-DD`), optional Department Summary worksheet, frozen headers, and alternating nude row styling.
- **Settings**: Academic term and `StudentID` prefix preferences plus a **Microsoft Excel Online via Power Automate** status and connection-test panel (without exposing the flow URL or shared secret to the browser).

---

## 🛠 Technology Stack

| Layer | Technology | Role |
|---|---|---|
| **Frontend** | HTML5, CSS3 (Custom Properties), Vanilla JavaScript | Five-page SPA (`public/`) with light nude theme (`#F7F3EF`, `#FFFEFC`, `#A88F7A`) |
| **Backend** | Node.js, Express.js 4 | REST API, strict input validation, error/timeout handling, static serving |
| **Integration** | Microsoft Power Automate (`axios`) | Authenticated HTTP intermediary between Express and Excel Online |
| **Permanent Storage** | Microsoft Excel Online (`StudentsTable`) | Authoritative OneDrive workbook storage |
| **Report Export** | ExcelJS | Formatted `.xlsx` workbook generation |
| **Configuration** | `dotenv` | Backend-only environment variable management |

---

## 🏗 Power Automate & Excel Integration Architecture

```mermaid
flowchart LR
    Browser["Browser SPA (public/)"] -->|REST JSON /api/*| Express["Express Backend (server.js)"]
    Express -->|POST + x-shared-secret| PA["Power Automate Flow"]
    PA -->|Excel Online Connector| Excel[("Existing OneDrive Workbook: StudentsTable")]
```

1. **Browser → Express**: The frontend communicates exclusively with Express `/api/*` endpoints. Neither `POWER_AUTOMATE_FLOW_URL` nor `POWER_AUTOMATE_SHARED_SECRET` is ever sent to or embedded in frontend JavaScript or HTML.
2. **Express → Power Automate**: `powerAutomate.js` sends `POST` requests with JSON payloads (`action`: `list`, `add`, `update`, `delete`) and authenticates using the `x-shared-secret` HTTP header, with a configurable request timeout (`15000ms` default) and sanitized error responses.
3. **Power Automate → Excel Online**: The Cloud Flow verifies `x-shared-secret`, switches on `action`, and executes the corresponding Excel Online table action against `StudentsTable` in your existing OneDrive workbook.
4. **Live Statistics**: `/api/stats`, `/api/recent`, `/api/students`, and `/api/export` read live records directly from Excel via Power Automate so counts, search, and filters always reflect the actual workbook state.

---

## 📊 Excel Storage Explanation

StudentHub writes directly to your **existing OneDrive Excel Online workbook** (it never creates a new workbook):

- **Workbook Link:** [Existing OneDrive Excel Workbook](https://1drv.ms/x/c/4bd297cfb80acd78/IQBGK_ijibSXQbYyatCTJ6h5AUfTYecO4Og4R8vvTxRMy3k?e=GV070T)
- **Table Name:** `StudentsTable`
- **Columns:**
  - `StudentID` — Unique identifier (e.g., `STU-1001`)
  - `StudentName` — Full student name
  - `DateOfBirth` — Stored as `YYYY-MM-DD` (backend also normalizes Excel serial numbers, ISO timestamps, and `DD/MM/YYYY` when reading)
  - `Subject` — `Computer Science`, `Mathematics`, or `Physics`

> **Connector note:** Because this workbook is hosted on personal OneDrive (`1drv.ms`), use the **Excel Online (OneDrive)** connector in Power Automate if you sign in with a personal Microsoft account (`outlook.com` / `hotmail.com` / `live.com`), or **Excel Online (Business)** if the workbook is stored in OneDrive for Business / SharePoint under a Microsoft 365 work or school account.

---

## ⚡ Power Automate Setup Guide

Create one Cloud Flow in [make.powerautomate.com](https://make.powerautomate.com) to handle `list`, `add`, `update`, and `delete` operations on `StudentsTable`.

### Step 1: Add the HTTP Trigger
1. Go to **Create → Instant cloud flow → Skip**.
2. Add the **When an HTTP request is received** trigger.
3. Set **Who can trigger the flow** to **Anyone** (access is enforced by the flow's secret SAS URL plus the `x-shared-secret` header check below).
4. Set **Method** to `POST` and paste this **Request Body JSON Schema**:

```json
{
  "type": "object",
  "properties": {
    "action": { "type": "string" },
    "StudentID": { "type": "string" },
    "StudentName": { "type": "string" },
    "DateOfBirth": { "type": "string" },
    "Subject": { "type": "string" }
  },
  "required": ["action"]
}
```

### Step 2: Validate `x-shared-secret`
Add a **Condition** action right after the trigger:
- **Left value (Expression):** `triggerOutputs()?['headers']?['x-shared-secret']`
- **Operator:** `is equal to`
- **Right value:** your chosen secret string (must match `POWER_AUTOMATE_SHARED_SECRET` in `.env`)

In **If no**:
1. Add **Response** (`Status Code`: `401`, `Body`: `{ "success": false, "error": "Unauthorized" }`).
2. Add **Terminate** (`Status`: `Succeeded`).

### Step 3: Route CRUD Operations with a Switch
In **If yes**, add a **Switch** action on `triggerBody()?['action']` with these cases using your Excel Online connector (`StudentsTable`):

1. **Case `list`**:
   - **List rows present in a table** on `StudentsTable` (set **DateTime Format** to `ISO 8601`).
   - **Response** (`200`, `Content-Type: application/json`):
     ```json
     {
       "students": @{body('List_rows_present_in_a_table')?['value']}
     }
     ```
2. **Case `add`**:
   - **Add a row into a table** on `StudentsTable` mapping `StudentID`, `StudentName`, `DateOfBirth`, and `Subject` from `triggerBody()`.
   - **Response** (`201`, `Content-Type: application/json`):
     ```json
     { "success": true }
     ```
3. **Case `update`**:
   - **Update a row** on `StudentsTable` with **Key Column** = `StudentID`, **Key Value** = `@{triggerBody()?['StudentID']}`, updating `StudentName`, `DateOfBirth`, and `Subject`.
   - **Response** (`200`, `Content-Type: application/json`):
     ```json
     { "success": true }
     ```
4. **Case `delete`**:
   - **Delete a row** on `StudentsTable` with **Key Column** = `StudentID`, **Key Value** = `@{triggerBody()?['StudentID']}`.
   - **Response** (`200`, `Content-Type: application/json`):
     ```json
     { "success": true }
     ```
5. **Default**:
   - **Response** (`400`): `{ "success": false, "error": "Unsupported action" }`

### Step 4: Save & Copy the Flow URL
Save the flow, expand **When an HTTP request is received**, and copy the generated **HTTP POST URL**.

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
POWER_AUTOMATE_FLOW_URL=https://your-power-automate-http-trigger-url
POWER_AUTOMATE_SHARED_SECRET=your-strong-shared-secret
```

---

## 💻 Localhost Execution Instructions

```bash
# Start the Express server
npm start
```

1. Open [http://localhost:3000](http://localhost:3000) in your browser.
2. Go to **Settings → Microsoft Excel Online via Power Automate**.
3. Click **Test Connection** to confirm Express can reach your Power Automate flow and read `StudentsTable`.

---

## 📝 Example Student Registration Workflow

1. On the **Dashboard** (or **Add Student** page), enter:
   - **Student Name:** `Maya Lin`
   - **Date of Birth:** `2004-03-14`
   - **Subject:** `Computer Science`
2. Click **Add Student**.
3. Client-side validation checks required fields and past date of birth, then sends `POST /api/students`.
4. Express validates all inputs, queries `StudentsTable` via Power Automate to determine the next unique `StudentID` (e.g., `STU-1005`), and sends `{ action: "add", StudentID, StudentName, DateOfBirth, Subject }` to Power Automate.
5. Power Automate appends the row into `StudentsTable` in your OneDrive workbook.
6. The UI shows a confirmation toast, reloads the student table, and refreshes all four dashboard statistic cards from live Excel records.

---

## 🔄 CRUD Operations & Export Functionality

| Operation | Flow Action | API Endpoint | Behaviour |
|---|---|---|---|
| **Create (Add)** | `add` | `POST /api/students` | Validates inputs, assigns unique `StudentID` (or checks uniqueness with `409` if supplied), appends row to `StudentsTable` |
| **Read (List / One)** | `list` | `GET /api/students`, `GET /api/students/:studentId` | Fetches live rows from `StudentsTable`, normalizes Excel dates, supports `?search=` and `?subject=` |
| **Update** | `update` | `PUT /api/students/:studentId` | Validates inputs, verifies `StudentID` exists, updates `StudentName`, `DateOfBirth`, `Subject` in `StudentsTable` |
| **Delete** | `delete` | `DELETE /api/students/:studentId` | Verifies `StudentID` exists and deletes the matching row from `StudentsTable` |
| **Export** | `list` | `GET /api/export` | Builds a styled `.xlsx` report via ExcelJS (`?subject=`, `?dateFormat=`, `?includeSummary=`, `?freezeHeader=`) |

---

## 💾 Preserving Existing Student Records

Previously recorded students (`STU-1001` through `STU-1004`) are preserved in `migration-data.json`.

Once `.env` is configured and your Power Automate flow is active, you can optionally run:

```bash
npm run import-records
```

This script reads `StudentsTable` first and inserts only any `StudentID` from `migration-data.json` that is not already present, ensuring existing workbook rows are preserved.

---

## 🔌 API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Server health and Power Automate configuration flag |
| `GET` | `/api/power-automate/status` | Live Power Automate & `StudentsTable` connection status (no secrets returned) |
| `POST` | `/api/power-automate/test-connection` | Trigger a live connection check against `StudentsTable` |
| `GET` | `/api/students` | List all students from Excel (`?search=` `?subject=`) |
| `GET` | `/api/students/:studentId` | Get a single student by `StudentID` |
| `POST` | `/api/students` | Validate and add a new student to `StudentsTable` |
| `PUT` | `/api/students/:studentId` | Validate and update an existing student by `StudentID` |
| `DELETE` | `/api/students/:studentId` | Delete a student by `StudentID` |
| `GET` | `/api/stats` | Dashboard totals and per-subject counts from live Excel rows |
| `GET` | `/api/recent` | Latest 3 student registrations from Excel |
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
