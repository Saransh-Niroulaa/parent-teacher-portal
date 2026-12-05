# Frontend Architecture (`src/`)

The frontend is a React 19 + TypeScript single-page application bundled with `esbuild-wasm` (`scripts/build.mjs`) and served by Express (`server/index.js`).

## Core Files
- [`main.tsx`](main.tsx) — Wraps `<App />` in `@clerk/react`'s `<ClerkProvider>` with `CLERK_PUBLISHABLE_KEY` and mounts into `#root`.
- [`App.tsx`](App.tsx) — Root application shell:
  - Uses `@clerk/react` (`useAuth`, `<Show when="signed-out">`, `<Show when="signed-in">`, `<UserButton />`) and registers `getToken` with `api.ts`.
  - Manages theme (`light` / `dark` persisted under `atrium_theme` with `prefers-color-scheme` fallback), desktop sidebar collapse state (`atrium_sidebar_collapsed`), `PortalBootstrap`, active student selection (`activeStudentId`), `StudentSummary`, conference list, active tab, toast notifications, and collapsible mobile menu (`mobileNavOpen`).
  - Handles client-side `/privacy` and `/terms` navigation via `window.history.pushState` and `popstate` events.
  - Renders skeleton loaders during Clerk initialization, bootstrap loading, and student switching.
- [`api.ts`](api.ts) — Typed `apiRequest<T>(path, options)` wrapper around `fetch`. Attaches the live Clerk session token (`Authorization: Bearer <token>`) via `setTokenGetter` and surfaces server JSON `{ error }` messages.
- [`types.ts`](types.ts) — TypeScript interfaces (`User`, `Student`, `SchoolClass`, `Grade`, `AttendanceRecord`, `LeaveRequest`, `Assignment`, `Announcement`, `Message`, `ConferenceSlot`, `PortalBootstrap`, `StudentSummary`, `AdminOverview`).

---

## Components (`src/components/`)
| Component | Role / Purpose |
| --- | --- |
| [`Icons.tsx`](components/Icons.tsx) | Minimal inline stroke SVG icons (`SendIcon`, `PlusIcon`, `TrashIcon`, `CheckIcon`, `CloseIcon`, `MenuIcon`, `SidebarIcon`, `SunIcon`, `MoonIcon`) used strictly where icons clarify actions. Zero external icon dependencies. |
| [`LoginView.tsx`](components/LoginView.tsx) | Unauthenticated landing and sign-in screen. Includes a 3-way `Parent \| Teacher \| Admin` role selector (`atrium_intended_role`), live interactive product preview frame, Clerk `<SignInButton mode="modal">` / `<SignUpButton mode="modal">` controls, theme toggle, and Privacy/Terms links. |
| [`LegalPage.tsx`](components/LegalPage.tsx) | Renders `/privacy` and `/terms` documentation reflecting the application's actual SQLite storage, scrypt password hashing, and `localStorage` session token behavior, with school-specific legal details marked `[DRAFT FOR REVIEW]`. |
| [`AdminDashboardTab.tsx`](components/AdminDashboardTab.tsx) | Dedicated school-wide Administrator dashboard showing enrollment/faculty/attendance/grade KPIs, class performance & homeroom management, new class creation, faculty-to-class assignment controls, user role management, pending leave approval/decline, and announcement moderation. |
| [`OverviewTab.tsx`](components/OverviewTab.tsx) | Parent & Teacher dashboards: interactive **Classes You Teach** cards and student quick actions for teachers, plus student KPIs, recent grades, homework, student profile, and announcements. |
| [`GradesTab.tsx`](components/GradesTab.tsx) | Subject average progress bars, subject and term filters, assessment table, and inline create/edit/delete gradebook controls for teachers and administrators. |
| [`AttendanceTab.tsx`](components/AttendanceTab.tsx) | Daily attendance table with status summary counts (`Present`, `Late`, `Excused`, `Absent`). For parents: absence/leave request form with date-range validation and status history. For teachers/admin: class & date roll-call editor (pre-loading saved records via `GET /api/attendance`) plus leave request approval/decline controls with optional notes. |
| [`AssignmentsTab.tsx`](components/AssignmentsTab.tsx) | Homework checklist where completion status toggles per student (`Pending` / `Completed`), plus assignment creation and deletion for teachers/admin. |
| [`MessagesTab.tsx`](components/MessagesTab.tsx) | Two-pane contacts list (with search filter) and message thread with unread badges, student context tags, auto-scroll to newest message, and skeleton loading states. |
| [`ConferencesTab.tsx`](components/ConferencesTab.tsx) | Split view of scheduled/completed conferences and open faculty slots. Parents can book open slots with a topic or cancel bookings; teachers/admin can open new slots, delete unbooked slots, or complete sessions with custom meeting notes. |
| [`DirectoryTab.tsx`](components/DirectoryTab.tsx) | Staff-only view with searchable student/family roster (`View student` / remove student), announcement publisher, and student enrollment form (for teachers on their classes and administrators). |

---

## Styling & Accessibility (`src/styles/portal.css`)
- **Color Tokens & Dark Mode:**
  - Light mode (`:root`): `--bg-page: #f5f5f7`, `--bg-surface: #ffffff`, `--bg-subtle: #efeff2`, `--text-primary: #1d1d1f`, `--accent: #0057b8`, `--accent-solid: #0057b8`.
  - Dark mode (`:root[data-theme="dark"]`): `--bg-page: #111113`, `--bg-surface: #1b1b1e`, `--bg-subtle: #252529`, `--text-primary: #f5f5f7`, `--accent: #4c9aff`, `--accent-solid: #1a66cc`.
  - Semantic status tags: `.tag-ok`, `.tag-warn`, `.tag-bad`, `.tag-accent`, `.tag-neutral`.
- **Typography:** Native system UI stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", Helvetica, Arial, sans-serif`) with `.num` (`font-variant-numeric: tabular-nums`) for aligned scores, percentages, dates, and roll numbers.
- **Accessibility & Motion:**
  - Visible `:focus-visible` `2px` outline in `--accent`.
  - `@media (prefers-reduced-motion: reduce)` disables animations and transitions.
  - Accessible `aria-label`, `aria-busy`, `aria-expanded`, and `role="alert"` attributes on dynamic controls and status regions.
- **Responsive Breakpoints:**
  - `<= 980px`: Collapses sidebar navigation behind a `Menu` button, stacks two-column and asymmetric grids into single-column layouts, and stacks the Messages contacts list above the conversation thread.
  - `<= 600px`: Tightens padding, converts KPI and form grids to single columns, and stacks the message composer bar vertically.

