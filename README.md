# Atrium Academy — Parent–Teacher Portal

A full-stack **Parent–Teacher Portal** built for seamless communication and academic tracking between families, faculty, and school administration.

## Tech Stack
- **Frontend:** React 19, TypeScript, `esbuild-wasm` bundler, Lucide Icons, custom CSS design system (`src/styles/portal.css`)
- **Backend:** Node.js (v24), Express 4, built-in `node:sqlite` (`DatabaseSync`), `node:crypto` (`scrypt` + HMAC-SHA256 JWT)
- **Testing:** Node.js built-in test runner (`node --test`)

## Key Features
- **Role-Based Access Control:** Separate tailored portals for **Parents**, **Teachers**, and **Administrators**.
- **Multi-Child Switcher:** Parents with multiple enrolled children can toggle between each student's dossier from the header.
- **Grades & Academic Progress:** Subject averages with progress bars, assessment ledger, faculty remarks, and teacher gradebook entry/deletion.
- **Daily Attendance & Leave Notices:** Attendance log, bulk class roll-call editor for teachers, parent leave-request submissions, and teacher approval/decline workflow.
- **Homework & Study Dispatch:** Class assignment publishing by teachers and completion tracking.
- **Direct Messaging:** Two-pane Parent–Teacher inbox with unread counts and student context tags.
- **1-on-1 Conference Scheduler:** Teachers open in-person or video conference slots; parents book available slots with an agenda topic or cancel; teachers can mark sessions complete.
- **School & Class Announcements + Roster:** Faculty and admin notices plus admin student enrollment.

## Getting Started

1. **Install dependencies** (already installed if cloned/run here):
   ```bash
   npm install
   ```

2. **Run in development mode** (watches frontend bundle with `esbuild-wasm` and restarts Express API on `:4000`):
   ```bash
   npm run dev
   ```
   Then open [http://localhost:4000](http://localhost:4000).

3. **Run in production mode**:
   ```bash
   npm run build
   npm start
   ```
   Serves both the API and the built frontend on [http://localhost:4000](http://localhost:4000).

4. **Run automated tests & typecheck**:
   ```bash
   npm test
   npm run typecheck
   ```

## Demo Accounts
All seeded demo accounts use password **`Portal@2026`** (and have 1-click sign-in buttons on the login page):
- **Parent (2 children):** `maya.patel@family.org`
- **Teacher (Math & 7B Homeroom):** `j.mercer@atrium.edu`
- **Teacher (Science & 4A Homeroom):** `e.rostova@atrium.edu`
- **Admin (Principal Coordinator):** `admin@atrium.edu`
