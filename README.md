# Atrium Academy: Parent-Teacher Portal

A full-stack **Parent-Teacher Portal** built with React, TypeScript, Express, and Node.js built-in SQLite (`node:sqlite`). It connects parents, teachers, and school administrators in one workspace for academic grades, daily attendance and leave notices, homework tracking, direct messaging, 1-on-1 conference scheduling, and school announcements.

## Table of Contents
- [Documentation Map](#documentation-map)
- [Tech Stack & Design Choices](#tech-stack--design-choices)
- [Features by Role](#features-by-role)
- [Project Structure](#project-structure)
- [Prerequisites & Installation](#prerequisites--installation)
- [Environment Variables](#environment-variables)
- [Available Scripts](#available-scripts)
- [Demo Accounts & Seeded Data](#demo-accounts--seeded-data)
- [Testing & Verification](#testing--verification)
- [Build System Note (Windows)](#build-system-note-windows)

---

## Documentation Map
- **Root (`README.md`)**: Project overview, setup, scripts, environment variables, and demo accounts.
- **Backend & Database ([`server/README.md`](server/README.md))**: SQLite schema, seeded dataset, authentication & RBAC rules, full REST API reference, and integration tests.
- **Frontend Architecture ([`src/README.md`](src/README.md))**: React component hierarchy, state and API client flow, CSS design tokens, accessibility, legal pages (`/privacy`, `/terms`), and responsive behavior.

---

## Tech Stack & Design Choices
- **Frontend:** React 19, TypeScript (strict mode), `@clerk/react` (`ClerkProvider`, `Show`, `SignInButton`, `SignUpButton`, `UserButton`), custom inline stroke SVG icons (`src/components/Icons.tsx`), and a CSS custom-property design system (`src/styles/portal.css`) with light/dark modes.
- **Bundler:** `esbuild-wasm` (`scripts/build.mjs`) producing `dist/index.html`, `dist/assets/main.js`, and `dist/assets/main.css`.
- **Backend:** Node.js (`v24+`), Express 4, `@clerk/express` (`clerkMiddleware`, `getAuth`, `createClerkClient`), `cors`, and `node:sqlite` (`DatabaseSync`).
- **Testing:** Node.js built-in test runner (`node --test`) executing HTTP integration tests against an in-memory SQLite database.

---

## Features by Role

### Parent
- **Multi-Child Switcher:** Switch between all linked children from the header bar (e.g., Aarav Patel in Grade 7B and Diya Patel in Grade 4A).
- **Overview Dashboard:** Term average, attendance rate, pending homework count, upcoming conferences, recent grades/remarks, and school/class announcements.
- **Grades & Progress:** Subject-level averages with progress bars and a subject-filterable table of assessments and teacher remarks.
- **Attendance & Leave Notices:** Daily attendance log (`Present`, `Absent`, `Late`, `Excused`) plus a form to submit dated absence/leave requests to faculty.
- **Homework Tracking:** View active class assignments and toggle completion status (`Pending` / `Completed`).
- **Direct Messaging:** Two-pane inbox to message teachers and administrators with student context tags and unread counters.
- **Conference Booking:** Browse open faculty slots (`In-Person` or `Video Call`), book a slot with a discussion topic, or cancel an existing booking.

### Teacher
- **Class Roll Call:** Select any class and date, auto-load existing saved attendance for that date, update statuses/notes, and save in bulk.
- **Leave Request Review:** Approve or decline parent-submitted leave requests with an optional teacher note.
- **Gradebook Management:** Record new assessments (`POST`), edit existing scores/remarks (`PATCH`), and remove entries (`DELETE`), with automatic letter grade calculation (`A` through `F`).
- **Homework Publisher:** Post new assignments to a class (auto-initializing `Pending` submission rows for enrolled students) and delete assignments.
- **Conference Slot Manager:** Publish new available conference slots, record meeting notes when marking booked sessions `Completed`, cancel bookings, or delete unbooked slots.
- **Announcements & Directory:** Inspect student/family contact records, publish class-specific or school-wide announcements, and delete announcements you authored.

### Administrator
- **Dedicated Admin Dashboard:** School-wide KPI summary (enrolled students, faculty/parent counts, school attendance rate, academic average, pending leave requests, booked conferences), class performance & homeroom assignment management (`POST /api/admin/classes`, `PATCH /api/admin/classes/:id`), faculty-to-class assignment controls, user role management, pending leave approval/decline, and announcement moderation.
- **Student Enrollment & Directory:** Register new students with roll number, class, linked parent account, date of birth, and house across any class.
- **Cross-Faculty Conference Management:** Create conference slots on behalf of any faculty member and manage all bookings.

---

## Project Structure
```text
parent-teacher-portal/
├── index.html                  # Root HTML shell
├── package.json                # Scripts and dependencies
├── tsconfig.json               # Strict TypeScript compiler configuration
├── scripts/
│   └── build.mjs               # esbuild-wasm frontend bundler (--watch / production)
├── server/
│   ├── README.md               # Detailed backend, database, and API docs
│   ├── index.js                # HTTP server entrypoint (loads .env, serves API + dist/)
│   ├── app.js                  # Express app factory, Clerk middleware, RBAC, REST routes
│   ├── db.js                   # SQLite schema, Clerk user linking, letter grades, seed
│   └── tests/
│       └── api.test.js         # End-to-end API integration test suite
└── src/
    ├── README.md               # Detailed frontend, styling, and component docs
    ├── main.tsx                # React 19 mount entrypoint
    ├── App.tsx                 # Authenticated shell, routing (/privacy, /terms), state
    ├── api.ts                  # Typed fetch wrapper + localStorage token persistence
    ├── types.ts                # Shared TypeScript domain interfaces
    ├── styles/
    │   └── portal.css          # Design tokens, layouts, skeletons, responsive rules
    └── components/
        ├── Icons.tsx           # Minimal inline SVG action icons
        ├── LoginView.tsx       # Landing preview, Clerk sign-in/register, 3-way role selector
        ├── LegalPage.tsx       # Privacy Policy & Terms of Service (drafts for review)
        ├── AdminDashboardTab.tsx # Dedicated school-wide Admin dashboard, classes, faculty, users
        ├── OverviewTab.tsx     # Parent & Teacher dashboards, class cards, KPIs, notices
        ├── GradesTab.tsx       # Subject averages + gradebook CRUD
        ├── AttendanceTab.tsx   # Daily log, bulk class roll call, leave request workflow
        ├── AssignmentsTab.tsx  # Homework checklist + staff assignment publisher
        ├── MessagesTab.tsx     # Two-pane parent-teacher messaging inbox
        ├── ConferencesTab.tsx  # 1-on-1 conference scheduler and meeting notes
        └── DirectoryTab.tsx    # Roster, announcement publisher, admin student enrollment
```

Runtime files created locally (ignored by git via `.gitignore`):
- `data/portal.db` — SQLite database file auto-created and seeded on first run.
- `dist/` — Built frontend bundle (`index.html`, `assets/main.js`, `assets/main.css`).

---

## Prerequisites & Installation
- **Node.js `v24.14.1` or newer** (required for built-in `node:sqlite`).
- **npm `10+` / `11+`**.

Install dependencies:
```bash
npm install
```

---

## Environment Variables
Copy `.env.example` to `.env` and add your Clerk secret key from the Clerk Dashboard (`app_3N18HqVkEjxq3Ge8RdrB532NdyE`):

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `4000` | Port for the Express API and static frontend server (`server/index.js`). |
| `CLERK_PUBLISHABLE_KEY` | `pk_test_...` (`app_3N18HqVkEjxq3Ge8RdrB532NdyE`) | Public Clerk publishable key bundled into the React frontend (`scripts/build.mjs`). |
| `CLERK_SECRET_KEY` | *(required on server)* | Private Clerk secret key used by `@clerk/express` to verify session JWTs. **Never expose in client code or commit to git.** |

---

## Available Scripts
| Command | Purpose |
| --- | --- |
| `npm run dev` | Starts `node --watch server/index.js` and `node scripts/build.mjs --watch` concurrently. Open `http://localhost:4000`. |
| `npm run build` | Builds minified frontend bundle (`dist/assets/main.js`, `dist/assets/main.css`, `dist/index.html`) using `esbuild-wasm`. |
| `npm start` | Starts the Express server on `http://localhost:4000`, serving both `/api/*` and the built `dist/` frontend. |
| `npm run typecheck` | Runs `tsc --noEmit` with strict TypeScript checks. |
| `npm test` | Runs `node --test server/tests/api.test.js` against an isolated in-memory SQLite database. |

### Quick Start (Production Build + Server)
```bash
npm run build
npm start
```
Then open `http://localhost:4000`.

---

## Demo Accounts & Seeded Data
When `data/portal.db` is empty, `server/db.js` seeds 6 users, 2 classes (`Grade 7B`, `Grade 4A`), 4 students, 11 grades, 14 days of attendance per student, 1 pending leave request, 4 homework assignments, 4 messages, 5 conference slots, and 3 announcements.

All demo accounts share password **`Portal@2026`** (and have 1-click sign-in buttons on the login page):

| Role | Name | Email | Scope |
| --- | --- | --- | --- |
| Parent | Maya Patel | `maya.patel@family.org` | Parent of Aarav Patel (`Grade 7B`) & Diya Patel (`Grade 4A`) |
| Parent | David Chen | `david.chen@family.org` | Parent of Lucas Chen (`Grade 7B`) & Sofia Chen (`Grade 4A`) |
| Teacher | Mr. Julian Mercer | `j.mercer@atrium.edu` | Mathematics & Homeroom 7B |
| Teacher | Ms. Elena Rostova | `e.rostova@atrium.edu` | Natural Sciences & Homeroom 4A |
| Teacher | Mr. Samuel Okafor | `s.okafor@atrium.edu` | Literature & Humanities |
| Admin | Dr. Claire Vance | `admin@atrium.edu` | Academic Administration |

To reset the database back to the initial seed state, stop the server and delete `data/portal.db`.

---

## Testing & Verification
Run the full local verification pipeline:
```bash
npm run typecheck
npm run build
npm test
```
`server/tests/api.test.js` runs **12 integration tests** covering:
- Unauthenticated `401` enforcement
- Linking Clerk identities to seeded parent, teacher, and admin accounts
- Auto-provisioning new Clerk users, `POST /api/auth/role` switching (`parent`, `teacher`, `admin`), `POST /api/teacher/classes`, `DELETE /api/teacher/classes/:classId`, and teacher cross-class `403` isolation
- Dedicated Admin overview (`GET /api/admin/overview`), class creation/homeroom updates, faculty class assignments, user role updates, and `403` non-admin guards
- Parent child-linking (`POST /api/parent/link-student`) with DOB check (`404` on mismatch)
- Parent child-scoping and `403` isolation across families
- Grade creation, editing (`PATCH`), letter-grade computation, and parent `403` guards
- Attendance class/date lookup (`GET /api/attendance`) and automatic `'Excused'` attendance creation when approving leave requests
- Leave request date validation (`400`), creation, and teacher approval
- Conference time validation (`400`), booking, `409` double-booking & invalid transition guards, and slot deletion
- Direct messaging and assignment/announcement deletion
- Teacher/Admin student enrollment (`POST /api/students`, `DELETE /api/students/:id`) and `404` foreign-key checks

---

## Build System Note (Windows)
`npm run build` and `npm run dev` use **`scripts/build.mjs` (`esbuild-wasm`)**. On Windows environments with strict Application Control policies that block unsigned native `.node` or `.exe` binaries, `esbuild-wasm` executes purely inside Node's WebAssembly runtime with no native binary dependencies.
