# Backend & Database Documentation (`server/`)

This directory contains the Express REST API, authentication utilities, SQLite database layer, and automated API integration tests for the Atrium Academy Parent-Teacher Portal.

## Files
- [`index.js`](index.js) — Server entrypoint. Loads `.env` if present, reads `PORT` (default `4000`), initializes SQLite via `createDb()`, mounts `createApp(db)`, and starts listening.
- [`app.js`](app.js) — Express app factory (`createApp(db, options)`). Configures `@clerk/express` (`clerkMiddleware`, `getAuth`, `createClerkClient`), auto-links Clerk users to SQLite `users` records, enforces RBAC, and serves `dist/` with SPA fallback.
- [`db.js`](db.js) — Initializes the SQLite database (`DatabaseSync` from `node:sqlite`), enables foreign keys (`PRAGMA foreign_keys = ON`), creates all 11 tables (including `users.clerk_user_id`), exports `computeLetterGrade`, and seeds demo data when `users` is empty.
- [`tests/api.test.js`](tests/api.test.js) — Node native test suite (`node --test`) running against an isolated `:memory:` database and ephemeral HTTP port.

---

## Database Schema (`server/db.js`)

| Table | Key Columns & Constraints | Purpose |
| --- | --- | --- |
| `users` | `id`, `name`, `email` (`UNIQUE`), `password_hash`, `role` (`'parent' \| 'teacher' \| 'admin'`), `avatar_color`, `subject_specialty`, `phone`, `created_at` | Stores all parent, teacher, and administrator accounts. |
| `classes` | `id`, `name` (`UNIQUE`), `room`, `homeroom_teacher_id` (`FK -> users.id`) | Class sections (e.g., `Grade 7B`, `Grade 4A`). |
| `teacher_classes` | `id`, `teacher_id` (`FK`), `class_id` (`FK`), `subject`, `UNIQUE(teacher_id, class_id)` | Maps which classes and subjects each teacher teaches. |
| `students` | `id`, `name`, `roll_number` (`UNIQUE`), `class_id` (`FK`), `parent_id` (`FK`), `dob`, `house`, `created_at` | Enrolled learners linked to a class and a parent account. |
| `grades` | `id`, `student_id` (`FK`), `teacher_id` (`FK`), `subject`, `assessment_title`, `term`, `score`, `max_score`, `letter_grade`, `remark`, `graded_at` | Assessment scores and teacher remarks. |
| `attendance` | `id`, `student_id` (`FK`), `date`, `status` (`'Present' \| 'Absent' \| 'Late' \| 'Excused'`), `note`, `marked_by` (`FK`), `UNIQUE(student_id, date)` | Daily attendance log with upsert support per student/date. |
| `leave_requests` | `id`, `student_id` (`FK`), `parent_id` (`FK`), `date_from`, `date_to`, `reason`, `status` (`'Pending' \| 'Approved' \| 'Declined'`), `teacher_note`, `created_at` | Parent-submitted absence notices and faculty review status. |
| `assignments` | `id`, `class_id` (`FK`), `teacher_id` (`FK`), `subject`, `title`, `description`, `due_date`, `created_at` | Class homework postings. |
| `assignment_submissions` | `id`, `assignment_id` (`FK`), `student_id` (`FK`), `status` (`'Pending' \| 'Completed'`), `updated_at`, `UNIQUE(assignment_id, student_id)` | Tracks per-student completion status for each assignment. |
| `messages` | `id`, `sender_id` (`FK`), `receiver_id` (`FK`), `student_id` (`FK`), `body`, `read_at`, `created_at` | Direct parent-teacher correspondence with read timestamps. |
| `conference_slots` | `id`, `teacher_id` (`FK`), `date`, `start_time`, `end_time`, `mode` (`'In-Person' \| 'Video Call'`), `location_or_link`, `booked_by_parent_id` (`FK`), `student_id` (`FK`), `topic`, `status` (`'Available' \| 'Booked' \| 'Completed' \| 'Cancelled'`), `meeting_notes` | Faculty office-hour slots, bookings, and meeting notes. |
| `announcements` | `id`, `author_id` (`FK`), `class_id` (`FK`, nullable), `title`, `body`, `priority` (`'Normal' \| 'Important' \| 'Urgent'`), `created_at` | School-wide (`class_id IS NULL`) or class-scoped notices. |

### Grading Scale (`computeLetterGrade`)
Percentages `(score / maxScore) * 100` map to:
`>= 93`: `A` | `>= 90`: `A-` | `>= 87`: `B+` | `>= 83`: `B` | `>= 80`: `B-` | `>= 77`: `C+` | `>= 73`: `C` | `>= 70`: `C-` | `>= 65`: `D` | `< 65`: `F`.

---

## Authentication & Authorization (`server/app.js`, `server/db.js`)
- **Clerk Session Verification:** Protected `/api/*` routes verify Clerk session JWTs using `@clerk/express` (`clerkMiddleware` + `getAuth(req)`). When `CLERK_SECRET_KEY` is missing, protected routes respond with `503`.
- **Automatic User Linking & Provisioning:** On first authenticated request for a Clerk `userId`, `syncClerkUserToDb` matches `clerk_user_id`, `external_id`, or primary email against SQLite `users` (linking existing seeded rows automatically) or inserts a new `parent` row (or `publicMetadata.role`).
- **Data Scoping (`canAccessStudent`):** Parents can only read or mutate data (summaries, leave requests, homework completion, conference bookings) for students whose `parent_id` matches `req.user.id`. Cross-family requests return `403`.

---

## REST API Reference

### Health & Authentication
| Method & Path | Auth / Role | Request Body / Query | Response & Status Codes |
| --- | --- | --- | --- |
| `GET /api/health` | Public | — | `200 { ok: true, service, clerkConfigured, timestamp }` |
| `GET /api/auth/me` | Authenticated | — | `200 { user }` · `401` unauthenticated |
| `POST /api/auth/role` | Authenticated | `{ role ('parent' \| 'teacher' \| 'admin'), phone?, subject_specialty? }` | `200 { user }` · `400` invalid role |
| `POST /api/parent/link-student` | Parent | `{ roll_number, dob }` | `200 { student }` · `404` no matching student |
| `POST /api/teacher/classes` | Teacher, Admin | `{ name, room, subject? }` | `201 { schoolClass }` · `400` missing name/room |
| `DELETE /api/teacher/classes/:classId` | Teacher, Admin | — | `200 { ok: true }` · `404` assignment not found |

### Portal Bootstrap & Student Summaries
| Method & Path | Auth / Role | Request Body / Query | Response & Status Codes |
| --- | --- | --- | --- |
| `GET /api/portal/bootstrap` | Authenticated | — | `200 { user, students, classes, teachers, parents, announcements, unreadMessages }` (parents receive only their own children and relevant announcements) |
| `GET /api/students/:studentId/summary` | Owner parent, teacher, admin | — | `200 { student, stats, grades, attendance, leaveRequests, assignments }` · `403` wrong parent · `404` missing student |

### Grades
| Method & Path | Auth / Role | Request Body / Query | Response & Status Codes |
| --- | --- | --- | --- |
| `POST /api/grades` | Teacher, Admin | `{ student_id, subject, assessment_title, term?, score, max_score?, remark?, graded_at? }` | `201 { grade }` · `400` invalid score · `404` missing student |
| `PATCH /api/grades/:id` | Teacher, Admin | `{ subject?, assessment_title?, term?, score?, max_score?, remark? }` | `200 { grade }` · `400` invalid values · `404` missing grade |
| `DELETE /api/grades/:id` | Teacher, Admin | — | `200 { ok: true }` · `404` missing grade |

### Attendance & Leave Requests
| Method & Path | Auth / Role | Request Body / Query | Response & Status Codes |
| --- | --- | --- | --- |
| `GET /api/attendance` | Teacher, Admin | `?class_id=<id>&date=<YYYY-MM-DD>` | `200 { records }` · `400` missing params |
| `POST /api/attendance` | Teacher, Admin | Bulk `{ date, records: [{ student_id, status, note? }] }` or single `{ student_id, date, status, note? }` | `200 { ok: true, count }` or `{ attendance }` · `400` invalid status |
| `POST /api/leave-requests` | Parent (own child) | `{ student_id, date_from, date_to, reason }` | `201 { leaveRequest }` · `400` missing fields or `date_to < date_from` · `403` wrong parent |
| `GET /api/leave-requests` | Teacher, Admin | — | `200 { leaveRequests }` (pending requests sorted first) |
| `PATCH /api/leave-requests/:id` | Teacher (assigned class), Admin | `{ status ('Approved' \| 'Declined'), teacher_note? }` | `200 { leaveRequest }` (auto-upserts `'Excused'` attendance when `'Approved'`) · `403` unassigned class |

### Homework Assignments
| Method & Path | Auth / Role | Request Body / Query | Response & Status Codes |
| --- | --- | --- | --- |
| `POST /api/assignments` | Teacher, Admin | `{ class_id, subject, title, description, due_date }` | `201 { assignment }` (also initializes `Pending` submission rows for class students) · `404` missing class |
| `DELETE /api/assignments/:id` | Teacher, Admin | — | `200 { ok: true }` · `404` missing assignment |
| `PATCH /api/assignments/:assignmentId/submission` | Owner parent, teacher, admin | `{ student_id, status ('Pending' \| 'Completed') }` | `200 { ok: true, assignment_id, student_id, status }` · `403` / `404` |

### Direct Messaging
| Method & Path | Auth / Role | Request Body / Query | Response & Status Codes |
| --- | --- | --- | --- |
| `GET /api/messages` | Authenticated | Optional `?peerId=<userId>` (marks unread messages from `peerId` as read) | `200 { messages, contacts }` |
| `POST /api/messages` | Authenticated | `{ receiver_id, student_id?, body }` | `201 { message }` · `400` empty body · `404` recipient not found |

### Conferences
| Method & Path | Auth / Role | Request Body / Query | Response & Status Codes |
| --- | --- | --- | --- |
| `GET /api/conferences` | Authenticated | — | `200 { slots }` (parents see available + own bookings; teachers see own slots; admin sees all) |
| `POST /api/conferences` | Teacher, Admin | `{ date, start_time, end_time, mode ('In-Person' \| 'Video Call'), location_or_link, teacher_id? }` | `201 { slot }` · `400` invalid fields |
| `POST /api/conferences/:id/book` | Parent (own child) | `{ student_id, topic }` | `200 { slot }` · `409` slot no longer `'Available'` |
| `PATCH /api/conferences/:id/status` | Parent (cancel own) / Teacher (own) / Admin | `{ action ('cancel' \| 'complete'), meeting_notes? }` | `200 { ok: true, status? }` (parent cancel resets slot back to `'Available'`) |
| `DELETE /api/conferences/:id` | Teacher (own) / Admin | — | `200 { ok: true }` · `409` if slot is `'Booked'` |

### Announcements & Administration
| Method & Path | Auth / Role | Request Body / Query | Response & Status Codes |
| --- | --- | --- | --- |
| `POST /api/announcements` | Teacher, Admin | `{ class_id?, title, body, priority ('Normal' \| 'Important' \| 'Urgent') }` | `201 { announcement }` |
| `DELETE /api/announcements/:id` | Author teacher or Admin | — | `200 { ok: true }` · `403` if another teacher's post |
| `POST /api/students` | Teacher (own class), Admin | `{ name, roll_number, class_id, parent_id, dob, house? }` | `201 { student }` · `403` unassigned class · `404` missing class/parent · `409` duplicate `roll_number` |
| `POST /api/admin/students` | Admin | `{ name, roll_number, class_id, parent_id, dob, house? }` | Alias of `POST /api/students` restricted to Admin |
| `DELETE /api/students/:id` | Teacher (own class), Admin | — | `200 { ok: true }` · `403` unassigned class · `404` missing student |
| `GET /api/admin/overview` | Admin | — | `200 { metrics, classBreakdown, faculty, users }` · `403` non-admin |
| `POST /api/admin/classes` | Admin | `{ name, room, homeroom_teacher_id? }` | `201 { schoolClass }` · `400` missing fields · `409` duplicate name |
| `PATCH /api/admin/classes/:id` | Admin | `{ room?, homeroom_teacher_id? }` | `200 { schoolClass }` · `404` missing class/teacher |
| `POST /api/admin/teacher-classes` | Admin | `{ teacher_id, class_id, subject? }` | `201 { ok: true }` · `404` missing teacher/class |
| `DELETE /api/admin/teacher-classes` | Admin | `{ teacher_id, class_id }` | `200 { ok: true }` · `404` assignment not found |
| `PATCH /api/admin/users/:id/role` | Admin | `{ role ('parent' \| 'teacher' \| 'admin'), subject_specialty? }` | `200 { user }` · `400` invalid role · `404` missing user |

---

## Running Backend Tests
```bash
npm test
```
Tests run against `:memory:` SQLite with `serveStatic: false`, leaving `data/portal.db` untouched.

