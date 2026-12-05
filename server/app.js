import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { clerkMiddleware, createClerkClient, getAuth } from '@clerk/express';
import { computeLetterGrade } from './db.js';

const DEFAULT_CLERK_PUBLISHABLE_KEY =
  'pk_test_Y29uY3JldGUtaG9ybmV0LTI5MzguY2xlcmsuYWNjb3VudHMuZGV2JA';

function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...rest } = user;
  return rest;
}

function runInTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback errors if transaction was already closed
    }
    throw err;
  }
}

export function createApp(db, options = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const publishableKey =
    options.clerkPublishableKey ||
    process.env.CLERK_PUBLISHABLE_KEY ||
    process.env.VITE_CLERK_PUBLISHABLE_KEY ||
    DEFAULT_CLERK_PUBLISHABLE_KEY;
  const secretKey = options.clerkSecretKey ?? process.env.CLERK_SECRET_KEY ?? '';
  const hasCustomResolver = typeof options.resolveAuth === 'function';
  const clerkEnabled = !hasCustomResolver && Boolean(secretKey);

  const clerk = clerkEnabled
    ? createClerkClient({ publishableKey, secretKey })
    : null;

  if (clerkEnabled && clerk) {
    app.use('/api', clerkMiddleware({ publishableKey, secretKey, clerkClient: clerk }));
  }

  const syncClerkUserToDb = async ({ clerkUserId, email, name, externalId, role }) => {
    let user = db.prepare('SELECT * FROM users WHERE clerk_user_id = ?').get(clerkUserId);
    if (user) return user;

    if (externalId) {
      const byExtId = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(externalId));
      if (byExtId) {
        db.prepare('UPDATE users SET clerk_user_id = ? WHERE id = ?').run(clerkUserId, byExtId.id);
        return db.prepare('SELECT * FROM users WHERE id = ?').get(byExtId.id);
      }
    }

    if (email) {
      const normalizedEmail = String(email).trim().toLowerCase();
      const byEmail = db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(normalizedEmail);
      if (byEmail) {
        db.prepare('UPDATE users SET clerk_user_id = ? WHERE id = ?').run(clerkUserId, byEmail.id);
        return db.prepare('SELECT * FROM users WHERE id = ?').get(byEmail.id);
      }
    }

    const safeRole = ['parent', 'teacher', 'admin'].includes(role) ? role : 'parent';
    const safeEmail = email
      ? String(email).trim().toLowerCase()
      : `${clerkUserId}@users.clerk.local`;
    const safeName = (name && String(name).trim()) || safeEmail.split('@')[0] || 'Portal User';
    const colors = ['#1E4D3B', '#8C3B2B', '#3B4D6B', '#9A5B25', '#4A5D4E'];
    const avatarColor = colors[Math.floor(Math.random() * colors.length)];

    const info = db.prepare(`
      INSERT INTO users (clerk_user_id, name, email, password_hash, role, avatar_color, subject_specialty, phone)
      VALUES (?, ?, ?, '', ?, ?, ?, NULL)
    `).run(
      clerkUserId,
      safeName,
      safeEmail,
      safeRole,
      avatarColor,
      safeRole === 'teacher' ? 'Faculty' : null
    );
    return db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  };

  const requireAuth = async (req, res, next) => {
    try {
      if (hasCustomResolver) {
        const resolved = await options.resolveAuth(req);
        if (!resolved || !resolved.clerkUserId) {
          return res.status(401).json({ error: 'Authentication required' });
        }
        const localUser = await syncClerkUserToDb(resolved);
        req.user = sanitizeUser(localUser);
        return next();
      }

      if (!clerkEnabled || !clerk) {
        return res.status(503).json({
          error:
            'CLERK_SECRET_KEY is not configured on the server. Add CLERK_SECRET_KEY to .env and restart the server.',
        });
      }

      const auth = getAuth(req);
      if (!auth || !auth.userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      let localUser = db.prepare('SELECT * FROM users WHERE clerk_user_id = ?').get(auth.userId);
      if (!localUser) {
        const clerkUser = await clerk.users.getUser(auth.userId);
        const primaryEmail =
          clerkUser.emailAddresses?.find((e) => e.id === clerkUser.primaryEmailAddressId)?.emailAddress ||
          clerkUser.emailAddresses?.[0]?.emailAddress ||
          null;
        const fullName =
          [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ') ||
          clerkUser.username ||
          primaryEmail;
        const metaRole =
          typeof clerkUser.publicMetadata?.role === 'string'
            ? clerkUser.publicMetadata.role
            : 'parent';

        localUser = await syncClerkUserToDb({
          clerkUserId: auth.userId,
          email: primaryEmail,
          name: fullName,
          externalId: clerkUser.externalId,
          role: metaRole,
        });
      }

      req.user = sanitizeUser(localUser);
      return next();
    } catch (err) {
      return next(err);
    }
  };

  const requireRole = (...roles) => (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action' });
    }
    next();
  };

  const ensureTeacherHasClasses = (teacherId) => {
    const existing = db.prepare('SELECT COUNT(*) AS count FROM teacher_classes WHERE teacher_id = ?').get(teacherId);
    if (existing.count > 0) return;
    const allClasses = db.prepare('SELECT id FROM classes').all();
    const userRow = db.prepare('SELECT subject_specialty FROM users WHERE id = ?').get(teacherId);
    const subj = userRow?.subject_specialty || 'General Studies';
    const stmt = db.prepare('INSERT OR IGNORE INTO teacher_classes (teacher_id, class_id, subject) VALUES (?, ?, ?)');
    for (const c of allClasses) {
      stmt.run(teacherId, c.id, subj);
    }
  };

  const canAccessClass = (user, classId) => {
    const cls = db.prepare('SELECT * FROM classes WHERE id = ?').get(classId);
    if (!cls) return { ok: false, status: 404, error: 'Class not found' };
    if (user.role === 'admin') return { ok: true, schoolClass: cls };
    if (user.role === 'teacher') {
      ensureTeacherHasClasses(user.id);
      const teaches = db
        .prepare('SELECT 1 FROM teacher_classes WHERE teacher_id = ? AND class_id = ?')
        .get(user.id, classId);
      if (!teaches) {
        return { ok: false, status: 403, error: 'You may only manage classes you teach' };
      }
      return { ok: true, schoolClass: cls };
    }
    return { ok: false, status: 403, error: 'Insufficient permissions for this class' };
  };

  const canAccessStudent = (user, studentId) => {
    const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
    if (!student) return { ok: false, status: 404, error: 'Student not found' };
    if (user.role === 'parent' && student.parent_id !== user.id) {
      return { ok: false, status: 403, error: 'You may only view your own child records' };
    }
    if (user.role === 'teacher') {
      ensureTeacherHasClasses(user.id);
      const teaches = db
        .prepare('SELECT 1 FROM teacher_classes WHERE teacher_id = ? AND class_id = ?')
        .get(user.id, student.class_id);
      if (!teaches) {
        return { ok: false, status: 403, error: 'You may only access students in classes you teach' };
      }
    }
    return { ok: true, student };
  };

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'parent-teacher-portal',
      clerkConfigured: clerkEnabled,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  app.post('/api/auth/role', requireAuth, (req, res) => {
    const { role, phone, subject_specialty } = req.body || {};
    if (!['parent', 'teacher', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Role must be parent, teacher, or admin' });
    }

    db.prepare(`
      UPDATE users
      SET role = ?,
          phone = COALESCE(?, phone),
          subject_specialty = ?
      WHERE id = ?
    `).run(
      role,
      phone ? String(phone).trim() : null,
      role === 'teacher'
        ? (subject_specialty ? String(subject_specialty).trim() : 'Faculty')
        : role === 'admin'
          ? 'Academic Administration'
          : null,
      req.user.id
    );

    if (role === 'teacher') {
      ensureTeacherHasClasses(req.user.id);
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: sanitizeUser(updated) });
  });

  app.post('/api/parent/link-student', requireAuth, requireRole('parent'), (req, res) => {
    const { roll_number, dob } = req.body || {};
    if (!roll_number || !dob) {
      return res.status(400).json({ error: 'roll_number and dob are required' });
    }
    const student = db
      .prepare('SELECT * FROM students WHERE lower(roll_number) = lower(?) AND dob = ?')
      .get(String(roll_number).trim(), String(dob).trim());
    if (!student) {
      return res.status(404).json({ error: 'No student matched that roll number and date of birth' });
    }

    db.prepare('UPDATE students SET parent_id = ? WHERE id = ?').run(req.user.id, student.id);
    const linked = db.prepare(`
      SELECT s.*, c.name AS class_name, c.room AS class_room, p.name AS parent_name, p.email AS parent_email
      FROM students s
      JOIN classes c ON s.class_id = c.id
      JOIN users p ON s.parent_id = p.id
      WHERE s.id = ?
    `).get(student.id);
    res.json({ student: linked });
  });

  app.post('/api/teacher/classes', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const { name, room, subject = 'General Studies' } = req.body || {};
    if (!name || !room) {
      return res.status(400).json({ error: 'Class name and room are required' });
    }
    const cleanName = String(name).trim();
    const cleanRoom = String(room).trim();
    const cleanSubject = String(subject).trim() || 'General Studies';

    let cls = db.prepare('SELECT * FROM classes WHERE lower(name) = lower(?)').get(cleanName);
    if (!cls) {
      const info = db
        .prepare('INSERT INTO classes (name, room, homeroom_teacher_id) VALUES (?, ?, ?)')
        .run(cleanName, cleanRoom, req.user.id);
      cls = db.prepare('SELECT * FROM classes WHERE id = ?').get(info.lastInsertRowid);
    }

    db.prepare(`
      INSERT INTO teacher_classes (teacher_id, class_id, subject)
      VALUES (?, ?, ?)
      ON CONFLICT(teacher_id, class_id) DO UPDATE SET subject = excluded.subject
    `).run(req.user.id, cls.id, cleanSubject);

    res.status(201).json({ schoolClass: { ...cls, teaching_subject: cleanSubject } });
  });

  app.delete('/api/teacher/classes/:classId', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const classId = Number(req.params.classId);
    const info = db
      .prepare('DELETE FROM teacher_classes WHERE teacher_id = ? AND class_id = ?')
      .run(req.user.id, classId);
    if (info.changes === 0) {
      return res.status(404).json({ error: 'Class assignment not found' });
    }
    res.json({ ok: true });
  });

  app.get('/api/portal/bootstrap', requireAuth, (req, res) => {
    const baseStudentSql = `
      SELECT s.*, c.name AS class_name, c.room AS class_room, c.homeroom_teacher_id,
             ht.name AS homeroom_teacher_name, ht.email AS homeroom_teacher_email,
             p.name AS parent_name, p.email AS parent_email, p.phone AS parent_phone
      FROM students s
      JOIN classes c ON s.class_id = c.id
      LEFT JOIN users ht ON c.homeroom_teacher_id = ht.id
      JOIN users p ON s.parent_id = p.id
    `;

    let students;
    let classes;

    if (req.user.role === 'parent') {
      students = db.prepare(`${baseStudentSql} WHERE s.parent_id = ? ORDER BY s.name`).all(req.user.id);
      classes = db.prepare(`
        SELECT c.*, u.name AS homeroom_teacher_name,
               (SELECT COUNT(*) FROM students st WHERE st.class_id = c.id) AS student_count
        FROM classes c
        LEFT JOIN users u ON c.homeroom_teacher_id = u.id
        ORDER BY c.name
      `).all();
    } else if (req.user.role === 'teacher') {
      ensureTeacherHasClasses(req.user.id);
      classes = db.prepare(`
        SELECT c.*, u.name AS homeroom_teacher_name, tc.subject AS teaching_subject,
               (SELECT COUNT(*) FROM students st WHERE st.class_id = c.id) AS student_count
        FROM teacher_classes tc
        JOIN classes c ON tc.class_id = c.id
        LEFT JOIN users u ON c.homeroom_teacher_id = u.id
        WHERE tc.teacher_id = ?
        ORDER BY c.name
      `).all(req.user.id);

      students = db.prepare(`
        ${baseStudentSql}
        WHERE s.class_id IN (SELECT class_id FROM teacher_classes WHERE teacher_id = ?)
        ORDER BY c.name, s.name
      `).all(req.user.id);
    } else {
      classes = db.prepare(`
        SELECT c.*, u.name AS homeroom_teacher_name,
               (SELECT COUNT(*) FROM students st WHERE st.class_id = c.id) AS student_count
        FROM classes c
        LEFT JOIN users u ON c.homeroom_teacher_id = u.id
        ORDER BY c.name
      `).all();
      students = db.prepare(`${baseStudentSql} ORDER BY c.name, s.name`).all();
    }

    const teachers = db.prepare(`
      SELECT id, name, email, role, avatar_color, subject_specialty, phone
      FROM users WHERE role = 'teacher' ORDER BY name
    `).all();

    const parents = req.user.role === 'parent'
      ? []
      : db.prepare(`
          SELECT id, name, email, role, avatar_color, phone
          FROM users WHERE role = 'parent' ORDER BY name
        `).all();

    let announcements;
    if (req.user.role === 'parent') {
      const classIds = [...new Set(students.map((s) => s.class_id))];
      if (classIds.length === 0) {
        announcements = db.prepare(`
          SELECT a.*, u.name AS author_name, u.role AS author_role, c.name AS class_name
          FROM announcements a
          JOIN users u ON a.author_id = u.id
          LEFT JOIN classes c ON a.class_id = c.id
          WHERE a.class_id IS NULL
          ORDER BY a.created_at DESC, a.id DESC
        `).all();
      } else {
        const placeholders = classIds.map(() => '?').join(',');
        announcements = db.prepare(`
          SELECT a.*, u.name AS author_name, u.role AS author_role, c.name AS class_name
          FROM announcements a
          JOIN users u ON a.author_id = u.id
          LEFT JOIN classes c ON a.class_id = c.id
          WHERE a.class_id IS NULL OR a.class_id IN (${placeholders})
          ORDER BY a.created_at DESC, a.id DESC
        `).all(...classIds);
      }
    } else {
      announcements = db.prepare(`
        SELECT a.*, u.name AS author_name, u.role AS author_role, c.name AS class_name
        FROM announcements a
        JOIN users u ON a.author_id = u.id
        LEFT JOIN classes c ON a.class_id = c.id
        ORDER BY a.created_at DESC, a.id DESC
      `).all();
    }

    const unreadRow = db.prepare(`
      SELECT COUNT(*) AS count FROM messages WHERE receiver_id = ? AND read_at IS NULL
    `).get(req.user.id);

    res.json({
      user: req.user,
      students,
      classes,
      teachers,
      parents,
      announcements,
      unreadMessages: unreadRow.count,
    });
  });

  app.get('/api/students/:studentId/summary', requireAuth, (req, res) => {
    const studentId = Number(req.params.studentId);
    const access = canAccessStudent(req.user, studentId);
    if (!access.ok) {
      return res.status(access.status).json({ error: access.error });
    }
    const student = access.student;

    const grades = db.prepare(`
      SELECT g.*, u.name AS teacher_name
      FROM grades g
      JOIN users u ON g.teacher_id = u.id
      WHERE g.student_id = ?
      ORDER BY g.graded_at DESC, g.id DESC
    `).all(studentId);

    const attendance = db.prepare(`
      SELECT a.*, u.name AS marked_by_name
      FROM attendance a
      LEFT JOIN users u ON a.marked_by = u.id
      WHERE a.student_id = ?
      ORDER BY a.date DESC
    `).all(studentId);

    const leaveRequests = db.prepare(`
      SELECT lr.*, p.name AS parent_name
      FROM leave_requests lr
      JOIN users p ON lr.parent_id = p.id
      WHERE lr.student_id = ?
      ORDER BY lr.created_at DESC, lr.id DESC
    `).all(studentId);

    const assignments = db.prepare(`
      SELECT a.*, u.name AS teacher_name,
             COALESCE(sub.status, 'Pending') AS submission_status,
             sub.updated_at AS submission_updated_at
      FROM assignments a
      JOIN users u ON a.teacher_id = u.id
      LEFT JOIN assignment_submissions sub
        ON sub.assignment_id = a.id AND sub.student_id = ?
      WHERE a.class_id = ?
      ORDER BY a.due_date ASC, a.id DESC
    `).all(studentId, student.class_id);

    const avgScore = grades.length
      ? Math.round((grades.reduce((acc, g) => acc + (g.score / g.max_score) * 100, 0) / grades.length) * 10) / 10
      : null;
    const totalDays = attendance.length;
    const presentDays = attendance.filter((a) => a.status === 'Present' || a.status === 'Late').length;
    const attendanceRate = totalDays ? Math.round((presentDays / totalDays) * 1000) / 10 : 100;
    const pendingAssignments = assignments.filter((a) => a.submission_status !== 'Completed').length;

    res.json({
      student,
      stats: {
        avgScore,
        avgLetter: avgScore !== null ? computeLetterGrade(avgScore, 100) : 'N/A',
        attendanceRate,
        presentDays,
        totalDays,
        pendingAssignments,
      },
      grades,
      attendance,
      leaveRequests,
      assignments,
    });
  });

  app.post('/api/grades', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const { student_id, subject, assessment_title, term = 'Term 2 · 2026', score, max_score = 100, remark = '', graded_at } = req.body || {};
    if (!student_id || !subject || !assessment_title || score === undefined || score === null) {
      return res.status(400).json({ error: 'student_id, subject, assessment_title, and score are required' });
    }
    const numScore = Number(score);
    const numMax = Number(max_score);
    if (Number.isNaN(numScore) || Number.isNaN(numMax) || numMax <= 0 || numScore < 0 || numScore > numMax) {
      return res.status(400).json({ error: 'Score must be between 0 and max_score' });
    }
    const access = canAccessStudent(req.user, Number(student_id));
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const letter = computeLetterGrade(numScore, numMax);
    const dateStr = graded_at || new Date().toISOString().slice(0, 10);
    const info = db.prepare(`
      INSERT INTO grades (student_id, teacher_id, subject, assessment_title, term, score, max_score, letter_grade, remark, graded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      Number(student_id),
      req.user.id,
      String(subject).trim(),
      String(assessment_title).trim(),
      String(term).trim(),
      numScore,
      numMax,
      letter,
      remark ? String(remark).trim() : null,
      dateStr
    );
    const created = db.prepare(`
      SELECT g.*, u.name AS teacher_name FROM grades g JOIN users u ON g.teacher_id = u.id WHERE g.id = ?
    `).get(info.lastInsertRowid);
    res.status(201).json({ grade: created });
  });

  app.patch('/api/grades/:id', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const gradeId = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM grades WHERE id = ?').get(gradeId);
    if (!existing) return res.status(404).json({ error: 'Grade entry not found' });

    const access = canAccessStudent(req.user, existing.student_id);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const {
      subject = existing.subject,
      assessment_title = existing.assessment_title,
      term = existing.term,
      score = existing.score,
      max_score = existing.max_score,
      remark = existing.remark,
    } = req.body || {};

    const numScore = Number(score);
    const numMax = Number(max_score);
    if (!String(subject).trim() || !String(assessment_title).trim() || Number.isNaN(numScore) || Number.isNaN(numMax) || numMax <= 0 || numScore < 0 || numScore > numMax) {
      return res.status(400).json({ error: 'Valid subject, assessment_title, and score between 0 and max_score are required' });
    }

    const letter = computeLetterGrade(numScore, numMax);
    db.prepare(`
      UPDATE grades
      SET subject = ?, assessment_title = ?, term = ?, score = ?, max_score = ?, letter_grade = ?, remark = ?
      WHERE id = ?
    `).run(
      String(subject).trim(),
      String(assessment_title).trim(),
      String(term).trim(),
      numScore,
      numMax,
      letter,
      remark ? String(remark).trim() : null,
      gradeId
    );

    const updated = db.prepare(`
      SELECT g.*, u.name AS teacher_name FROM grades g JOIN users u ON g.teacher_id = u.id WHERE g.id = ?
    `).get(gradeId);
    res.json({ grade: updated });
  });

  app.delete('/api/grades/:id', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const existing = db.prepare('SELECT * FROM grades WHERE id = ?').get(Number(req.params.id));
    if (!existing) return res.status(404).json({ error: 'Grade entry not found' });
    const access = canAccessStudent(req.user, existing.student_id);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    db.prepare('DELETE FROM grades WHERE id = ?').run(existing.id);
    res.json({ ok: true });
  });

  app.get('/api/attendance', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const classId = Number(req.query.class_id);
    const date = req.query.date ? String(req.query.date) : null;
    if (!classId || !date) {
      return res.status(400).json({ error: 'class_id and date query parameters are required' });
    }
    const clsAccess = canAccessClass(req.user, classId);
    if (!clsAccess.ok) return res.status(clsAccess.status).json({ error: clsAccess.error });

    const records = db.prepare(`
      SELECT a.*
      FROM attendance a
      JOIN students s ON a.student_id = s.id
      WHERE s.class_id = ? AND a.date = ?
    `).all(classId, date);
    res.json({ records });
  });

  app.post('/api/attendance', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const { student_id, date, status, note = null, records } = req.body || {};
    const validStatuses = ['Present', 'Absent', 'Late', 'Excused'];
    const upsertStmt = db.prepare(`
      INSERT INTO attendance (student_id, date, status, note, marked_by)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(student_id, date) DO UPDATE SET
        status = excluded.status,
        note = excluded.note,
        marked_by = excluded.marked_by
    `);

    if (Array.isArray(records) && date) {
      for (const item of records) {
        if (!validStatuses.includes(item.status)) {
          return res.status(400).json({ error: `Invalid status: ${item.status}` });
        }
        const access = canAccessStudent(req.user, Number(item.student_id));
        if (!access.ok) return res.status(access.status).json({ error: access.error });
      }
      runInTransaction(db, () => {
        for (const item of records) {
          upsertStmt.run(Number(item.student_id), String(date), item.status, item.note || null, req.user.id);
        }
      });
      return res.json({ ok: true, count: records.length });
    }

    if (!student_id || !date || !validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Valid student_id, date, and status are required' });
    }
    const access = canAccessStudent(req.user, Number(student_id));
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    upsertStmt.run(Number(student_id), String(date), status, note || null, req.user.id);
    const updated = db.prepare(`
      SELECT a.*, u.name AS marked_by_name FROM attendance a LEFT JOIN users u ON a.marked_by = u.id
      WHERE a.student_id = ? AND a.date = ?
    `).get(Number(student_id), String(date));
    res.json({ attendance: updated });
  });

  app.post('/api/leave-requests', requireAuth, requireRole('parent'), (req, res) => {
    const { student_id, date_from, date_to, reason } = req.body || {};
    if (!student_id || !date_from || !date_to || !reason || !String(reason).trim()) {
      return res.status(400).json({ error: 'student_id, date_from, date_to, and reason are required' });
    }
    if (String(date_to) < String(date_from)) {
      return res.status(400).json({ error: 'End date cannot be earlier than start date' });
    }
    const access = canAccessStudent(req.user, Number(student_id));
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const info = db.prepare(`
      INSERT INTO leave_requests (student_id, parent_id, date_from, date_to, reason)
      VALUES (?, ?, ?, ?, ?)
    `).run(Number(student_id), req.user.id, String(date_from), String(date_to), String(reason).trim());

    const created = db.prepare(`
      SELECT lr.*, p.name AS parent_name FROM leave_requests lr JOIN users p ON lr.parent_id = p.id WHERE lr.id = ?
    `).get(info.lastInsertRowid);
    res.status(201).json({ leaveRequest: created });
  });

  app.get('/api/leave-requests', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const list = req.user.role === 'teacher'
      ? db.prepare(`
          SELECT lr.*, s.name AS student_name, c.name AS class_name, p.name AS parent_name
          FROM leave_requests lr
          JOIN students s ON lr.student_id = s.id
          JOIN classes c ON s.class_id = c.id
          JOIN users p ON lr.parent_id = p.id
          WHERE s.class_id IN (SELECT class_id FROM teacher_classes WHERE teacher_id = ?)
          ORDER BY CASE lr.status WHEN 'Pending' THEN 0 ELSE 1 END, lr.created_at DESC
        `).all(req.user.id)
      : db.prepare(`
          SELECT lr.*, s.name AS student_name, c.name AS class_name, p.name AS parent_name
          FROM leave_requests lr
          JOIN students s ON lr.student_id = s.id
          JOIN classes c ON s.class_id = c.id
          JOIN users p ON lr.parent_id = p.id
          ORDER BY CASE lr.status WHEN 'Pending' THEN 0 ELSE 1 END, lr.created_at DESC
        `).all();
    res.json({ leaveRequests: list });
  });

  app.patch('/api/leave-requests/:id', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const { status, teacher_note = null } = req.body || {};
    if (!['Approved', 'Declined'].includes(status)) {
      return res.status(400).json({ error: 'status must be Approved or Declined' });
    }
    const existing = db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(Number(req.params.id));
    if (!existing) return res.status(404).json({ error: 'Leave request not found' });

    const access = canAccessStudent(req.user, existing.student_id);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const noteText = teacher_note ? String(teacher_note).trim() : null;
    runInTransaction(db, () => {
      db.prepare(`
        UPDATE leave_requests SET status = ?, teacher_note = ? WHERE id = ?
      `).run(status, noteText, existing.id);

      if (status === 'Approved') {
        const start = new Date(`${existing.date_from}T00:00:00Z`);
        const end = new Date(`${existing.date_to}T00:00:00Z`);
        if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end >= start) {
          const upsertExcused = db.prepare(`
            INSERT INTO attendance (student_id, date, status, note, marked_by)
            VALUES (?, ?, 'Excused', ?, ?)
            ON CONFLICT(student_id, date) DO UPDATE SET
              status = 'Excused',
              note = excluded.note,
              marked_by = excluded.marked_by
          `);
          const cur = new Date(start);
          let guard = 0;
          while (cur <= end && guard < 31) {
            const iso = cur.toISOString().slice(0, 10);
            upsertExcused.run(
              existing.student_id,
              iso,
              `Approved leave: ${existing.reason}`,
              req.user.id
            );
            cur.setUTCDate(cur.getUTCDate() + 1);
            guard += 1;
          }
        }
      }
    });

    const updated = db.prepare(`
      SELECT lr.*, s.name AS student_name, p.name AS parent_name
      FROM leave_requests lr
      JOIN students s ON lr.student_id = s.id
      JOIN users p ON lr.parent_id = p.id
      WHERE lr.id = ?
    `).get(existing.id);
    res.json({ leaveRequest: updated });
  });

  app.post('/api/assignments', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const { class_id, subject, title, description, due_date } = req.body || {};
    if (!class_id || !subject || !title || !description || !due_date) {
      return res.status(400).json({ error: 'class_id, subject, title, description, and due_date are required' });
    }
    const clsAccess = canAccessClass(req.user, Number(class_id));
    if (!clsAccess.ok) return res.status(clsAccess.status).json({ error: clsAccess.error });

    const info = db.prepare(`
      INSERT INTO assignments (class_id, teacher_id, subject, title, description, due_date)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(Number(class_id), req.user.id, String(subject).trim(), String(title).trim(), String(description).trim(), String(due_date));

    const classStudents = db.prepare('SELECT id FROM students WHERE class_id = ?').all(Number(class_id));
    const subStmt = db.prepare(`
      INSERT OR IGNORE INTO assignment_submissions (assignment_id, student_id, status) VALUES (?, ?, 'Pending')
    `);
    for (const st of classStudents) {
      subStmt.run(info.lastInsertRowid, st.id);
    }

    const created = db.prepare(`
      SELECT a.*, u.name AS teacher_name FROM assignments a JOIN users u ON a.teacher_id = u.id WHERE a.id = ?
    `).get(info.lastInsertRowid);
    res.status(201).json({ assignment: created });
  });

  app.delete('/api/assignments/:id', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const existing = db.prepare('SELECT * FROM assignments WHERE id = ?').get(Number(req.params.id));
    if (!existing) return res.status(404).json({ error: 'Assignment not found' });
    const clsAccess = canAccessClass(req.user, existing.class_id);
    if (!clsAccess.ok) return res.status(clsAccess.status).json({ error: clsAccess.error });

    db.prepare('DELETE FROM assignments WHERE id = ?').run(existing.id);
    res.json({ ok: true });
  });

  app.patch('/api/assignments/:assignmentId/submission', requireAuth, (req, res) => {
    const assignmentId = Number(req.params.assignmentId);
    const { student_id, status } = req.body || {};
    if (!student_id || !['Pending', 'Completed'].includes(status)) {
      return res.status(400).json({ error: 'Valid student_id and status (Pending or Completed) required' });
    }
    const access = canAccessStudent(req.user, Number(student_id));
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const asg = db.prepare('SELECT * FROM assignments WHERE id = ?').get(assignmentId);
    if (!asg) return res.status(404).json({ error: 'Assignment not found' });

    db.prepare(`
      INSERT INTO assignment_submissions (assignment_id, student_id, status, updated_at)
      VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(assignment_id, student_id) DO UPDATE SET
        status = excluded.status,
        updated_at = datetime('now')
    `).run(assignmentId, Number(student_id), status);

    res.json({ ok: true, assignment_id: assignmentId, student_id: Number(student_id), status });
  });

  app.get('/api/messages', requireAuth, (req, res) => {
    const peerId = req.query.peerId ? Number(req.query.peerId) : null;
    if (peerId) {
      db.prepare(`
        UPDATE messages SET read_at = datetime('now')
        WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL
      `).run(peerId, req.user.id);
    }

    const messages = db.prepare(`
      SELECT m.*,
             su.name AS sender_name, su.role AS sender_role, su.avatar_color AS sender_color,
             ru.name AS receiver_name, ru.role AS receiver_role, ru.avatar_color AS receiver_color,
             st.name AS student_name
      FROM messages m
      JOIN users su ON m.sender_id = su.id
      JOIN users ru ON m.receiver_id = ru.id
      LEFT JOIN students st ON m.student_id = st.id
      WHERE m.sender_id = ? OR m.receiver_id = ?
      ORDER BY m.created_at ASC, m.id ASC
    `).all(req.user.id, req.user.id);

    const contacts = req.user.role === 'parent'
      ? db.prepare(`
          SELECT DISTINCT u.id, u.name, u.email, u.role, u.avatar_color, u.subject_specialty
          FROM users u
          WHERE u.id != ? AND (
            u.role = 'admin'
            OR u.id IN (
              SELECT tc.teacher_id
              FROM teacher_classes tc
              JOIN students st ON st.class_id = tc.class_id
              WHERE st.parent_id = ?
            )
            OR u.id IN (
              SELECT c.homeroom_teacher_id
              FROM classes c
              JOIN students st ON st.class_id = c.id
              WHERE st.parent_id = ? AND c.homeroom_teacher_id IS NOT NULL
            )
            OR u.id IN (
              SELECT sender_id FROM messages WHERE receiver_id = ?
              UNION
              SELECT receiver_id FROM messages WHERE sender_id = ?
            )
            OR (
              (SELECT COUNT(*) FROM students WHERE parent_id = ?) = 0
              AND u.role IN ('teacher', 'admin')
            )
          )
          ORDER BY u.role DESC, u.name
        `).all(req.user.id, req.user.id, req.user.id, req.user.id, req.user.id, req.user.id)
      : req.user.role === 'teacher'
        ? db.prepare(`
            SELECT DISTINCT u.id, u.name, u.email, u.role, u.avatar_color, u.phone, u.subject_specialty
            FROM users u
            WHERE u.id != ? AND (
              u.role IN ('teacher', 'admin')
              OR u.id IN (
                SELECT st.parent_id
                FROM students st
                JOIN teacher_classes tc ON tc.class_id = st.class_id
                WHERE tc.teacher_id = ?
              )
              OR u.id IN (
                SELECT sender_id FROM messages WHERE receiver_id = ?
                UNION
                SELECT receiver_id FROM messages WHERE sender_id = ?
              )
            )
            ORDER BY u.role, u.name
          `).all(req.user.id, req.user.id, req.user.id, req.user.id)
        : db.prepare(`
            SELECT id, name, email, role, avatar_color, phone, subject_specialty
            FROM users WHERE id != ? ORDER BY role, name
          `).all(req.user.id);

    res.json({ messages, contacts });
  });

  app.post('/api/messages', requireAuth, (req, res) => {
    const { receiver_id, student_id = null, body } = req.body || {};
    if (!receiver_id || !body || !String(body).trim()) {
      return res.status(400).json({ error: 'receiver_id and non-empty body are required' });
    }
    const receiver = db.prepare('SELECT id FROM users WHERE id = ?').get(Number(receiver_id));
    if (!receiver) return res.status(404).json({ error: 'Recipient not found' });

    const info = db.prepare(`
      INSERT INTO messages (sender_id, receiver_id, student_id, body)
      VALUES (?, ?, ?, ?)
    `).run(req.user.id, Number(receiver_id), student_id ? Number(student_id) : null, String(body).trim());

    const created = db.prepare(`
      SELECT m.*,
             su.name AS sender_name, su.role AS sender_role, su.avatar_color AS sender_color,
             ru.name AS receiver_name, ru.role AS receiver_role, ru.avatar_color AS receiver_color,
             st.name AS student_name
      FROM messages m
      JOIN users su ON m.sender_id = su.id
      JOIN users ru ON m.receiver_id = ru.id
      LEFT JOIN students st ON m.student_id = st.id
      WHERE m.id = ?
    `).get(info.lastInsertRowid);
    res.status(201).json({ message: created });
  });

  app.get('/api/conferences', requireAuth, (req, res) => {
    const baseSql = `
      SELECT cs.*,
             t.name AS teacher_name, t.subject_specialty AS teacher_specialty, t.avatar_color AS teacher_color,
             p.name AS parent_name,
             s.name AS student_name
      FROM conference_slots cs
      JOIN users t ON cs.teacher_id = t.id
      LEFT JOIN users p ON cs.booked_by_parent_id = p.id
      LEFT JOIN students s ON cs.student_id = s.id
    `;
    let slots;
    if (req.user.role === 'parent') {
      slots = db.prepare(`
        ${baseSql}
        WHERE cs.status = 'Available' OR cs.booked_by_parent_id = ?
        ORDER BY cs.date ASC, cs.start_time ASC
      `).all(req.user.id);
    } else if (req.user.role === 'teacher') {
      slots = db.prepare(`
        ${baseSql}
        WHERE cs.teacher_id = ?
        ORDER BY cs.date ASC, cs.start_time ASC
      `).all(req.user.id);
    } else {
      slots = db.prepare(`${baseSql} ORDER BY cs.date ASC, cs.start_time ASC`).all();
    }
    res.json({ slots });
  });

  app.post('/api/conferences', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const { date, start_time, end_time, mode, location_or_link, teacher_id } = req.body || {};
    if (!date || !start_time || !end_time || !['In-Person', 'Video Call'].includes(mode) || !location_or_link) {
      return res.status(400).json({ error: 'date, start_time, end_time, mode, and location_or_link are required' });
    }
    if (String(end_time) <= String(start_time)) {
      return res.status(400).json({ error: 'End time must be later than start time' });
    }
    const targetTeacherId = req.user.role === 'admin' && teacher_id ? Number(teacher_id) : req.user.id;
    const info = db.prepare(`
      INSERT INTO conference_slots (teacher_id, date, start_time, end_time, mode, location_or_link, status)
      VALUES (?, ?, ?, ?, ?, ?, 'Available')
    `).run(targetTeacherId, String(date), String(start_time), String(end_time), mode, String(location_or_link).trim());

    const created = db.prepare(`
      SELECT cs.*, t.name AS teacher_name, t.subject_specialty AS teacher_specialty, t.avatar_color AS teacher_color
      FROM conference_slots cs JOIN users t ON cs.teacher_id = t.id WHERE cs.id = ?
    `).get(info.lastInsertRowid);
    res.status(201).json({ slot: created });
  });

  app.post('/api/conferences/:id/book', requireAuth, requireRole('parent'), (req, res) => {
    const slotId = Number(req.params.id);
    const { student_id, topic } = req.body || {};
    if (!student_id || !topic || !String(topic).trim()) {
      return res.status(400).json({ error: 'student_id and topic are required' });
    }
    const access = canAccessStudent(req.user, Number(student_id));
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const result = db.prepare(`
      UPDATE conference_slots
      SET status = 'Booked',
          booked_by_parent_id = ?,
          student_id = ?,
          topic = ?
      WHERE id = ? AND status = 'Available'
    `).run(req.user.id, Number(student_id), String(topic).trim(), slotId);

    if (result.changes === 0) {
      return res.status(409).json({ error: 'This conference slot is no longer available' });
    }
    const updated = db.prepare(`
      SELECT cs.*, t.name AS teacher_name, t.subject_specialty AS teacher_specialty,
             p.name AS parent_name, s.name AS student_name
      FROM conference_slots cs
      JOIN users t ON cs.teacher_id = t.id
      LEFT JOIN users p ON cs.booked_by_parent_id = p.id
      LEFT JOIN students s ON cs.student_id = s.id
      WHERE cs.id = ?
    `).get(slotId);
    res.json({ slot: updated });
  });

  app.patch('/api/conferences/:id/status', requireAuth, (req, res) => {
    const slotId = Number(req.params.id);
    const { action, meeting_notes = null } = req.body || {};
    const slot = db.prepare('SELECT * FROM conference_slots WHERE id = ?').get(slotId);
    if (!slot) return res.status(404).json({ error: 'Conference slot not found' });

    if (req.user.role === 'parent') {
      if (slot.booked_by_parent_id !== req.user.id) {
        return res.status(403).json({ error: 'You may only cancel your own conference booking' });
      }
      if (action !== 'cancel') {
        return res.status(400).json({ error: 'Parents can only cancel booked conferences' });
      }
      db.prepare(`
        UPDATE conference_slots
        SET status = 'Available', booked_by_parent_id = NULL, student_id = NULL, topic = NULL
        WHERE id = ?
      `).run(slotId);
      return res.json({ ok: true });
    }

    if (!['teacher', 'admin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    if (req.user.role === 'teacher' && slot.teacher_id !== req.user.id) {
      return res.status(403).json({ error: 'You may only manage your own conference slots' });
    }
    if (!['complete', 'cancel'].includes(action)) {
      return res.status(400).json({ error: 'action must be complete or cancel' });
    }
    if (slot.status !== 'Booked') {
      return res.status(409).json({ error: `Cannot ${action} a conference that is currently ${slot.status}` });
    }
    const nextStatus = action === 'complete' ? 'Completed' : 'Cancelled';
    db.prepare(`
      UPDATE conference_slots SET status = ?, meeting_notes = ? WHERE id = ?
    `).run(nextStatus, meeting_notes ? String(meeting_notes).trim() : slot.meeting_notes, slotId);

    res.json({ ok: true, status: nextStatus });
  });

  app.delete('/api/conferences/:id', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const slotId = Number(req.params.id);
    const slot = db.prepare('SELECT * FROM conference_slots WHERE id = ?').get(slotId);
    if (!slot) return res.status(404).json({ error: 'Conference slot not found' });
    if (req.user.role === 'teacher' && slot.teacher_id !== req.user.id) {
      return res.status(403).json({ error: 'You may only remove your own conference slots' });
    }
    if (slot.status === 'Booked') {
      return res.status(409).json({ error: 'Cancel the booked conference before removing the slot' });
    }
    db.prepare('DELETE FROM conference_slots WHERE id = ?').run(slotId);
    res.json({ ok: true });
  });

  app.post('/api/announcements', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const { class_id = null, title, body, priority = 'Normal' } = req.body || {};
    if (!title || !body || !['Normal', 'Important', 'Urgent'].includes(priority)) {
      return res.status(400).json({ error: 'title, body, and valid priority are required' });
    }
    const info = db.prepare(`
      INSERT INTO announcements (author_id, class_id, title, body, priority)
      VALUES (?, ?, ?, ?, ?)
    `).run(req.user.id, class_id ? Number(class_id) : null, String(title).trim(), String(body).trim(), priority);

    const created = db.prepare(`
      SELECT a.*, u.name AS author_name, u.role AS author_role, c.name AS class_name
      FROM announcements a
      JOIN users u ON a.author_id = u.id
      LEFT JOIN classes c ON a.class_id = c.id
      WHERE a.id = ?
    `).get(info.lastInsertRowid);
    res.status(201).json({ announcement: created });
  });

  app.delete('/api/announcements/:id', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const annId = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM announcements WHERE id = ?').get(annId);
    if (!existing) return res.status(404).json({ error: 'Announcement not found' });
    if (req.user.role === 'teacher' && existing.author_id !== req.user.id) {
      return res.status(403).json({ error: 'You may only delete announcements you posted' });
    }
    db.prepare('DELETE FROM announcements WHERE id = ?').run(annId);
    res.json({ ok: true });
  });

  const createStudentHandler = (req, res) => {
    const { name, roll_number, class_id, parent_id, dob, house = 'Cedar' } = req.body || {};
    if (!name || !roll_number || !class_id || !parent_id || !dob) {
      return res.status(400).json({ error: 'name, roll_number, class_id, parent_id, and dob are required' });
    }
    const clsAccess = canAccessClass(req.user, Number(class_id));
    if (!clsAccess.ok) return res.status(clsAccess.status).json({ error: clsAccess.error });
    const parent = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'parent'").get(Number(parent_id));
    if (!parent) return res.status(404).json({ error: 'Selected parent account not found' });

    try {
      const info = db.prepare(`
        INSERT INTO students (name, roll_number, class_id, parent_id, dob, house)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(String(name).trim(), String(roll_number).trim(), Number(class_id), Number(parent_id), String(dob), String(house).trim());
      const created = db.prepare(`
        SELECT s.*, c.name AS class_name, c.room AS class_room, p.name AS parent_name, p.email AS parent_email
        FROM students s JOIN classes c ON s.class_id = c.id JOIN users p ON s.parent_id = p.id
        WHERE s.id = ?
      `).get(info.lastInsertRowid);
      res.status(201).json({ student: created });
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) {
        return res.status(409).json({ error: 'Roll number already exists' });
      }
      throw err;
    }
  };

  app.post('/api/students', requireAuth, requireRole('teacher', 'admin'), createStudentHandler);
  app.post('/api/admin/students', requireAuth, requireRole('admin'), createStudentHandler);

  app.delete('/api/students/:id', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
    const studentId = Number(req.params.id);
    const access = canAccessStudent(req.user, studentId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });
    db.prepare('DELETE FROM students WHERE id = ?').run(studentId);
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
    const totalStudents = db.prepare('SELECT COUNT(*) AS count FROM students').get().count;
    const totalTeachers = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'teacher'").get().count;
    const totalParents = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'parent'").get().count;
    const totalClasses = db.prepare('SELECT COUNT(*) AS count FROM classes').get().count;
    const pendingLeaveRequests = db.prepare("SELECT COUNT(*) AS count FROM leave_requests WHERE status = 'Pending'").get().count;
    const bookedConferences = db.prepare("SELECT COUNT(*) AS count FROM conference_slots WHERE status = 'Booked'").get().count;

    const attTotals = db.prepare(`
      SELECT COUNT(*) AS total,
             SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) AS attended
      FROM attendance
    `).get();
    const schoolAttendanceRate = attTotals.total
      ? Math.round(((attTotals.attended || 0) / attTotals.total) * 1000) / 10
      : 100;

    const gradeAvgRow = db.prepare(`
      SELECT AVG((score * 100.0) / max_score) AS avg_pct FROM grades
    `).get();
    const schoolAverageScore = gradeAvgRow.avg_pct !== null && gradeAvgRow.avg_pct !== undefined
      ? Math.round(gradeAvgRow.avg_pct * 10) / 10
      : null;

    const classBreakdown = db.prepare(`
      SELECT c.id, c.name, c.room, c.homeroom_teacher_id, u.name AS homeroom_teacher_name,
             (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count,
             (SELECT ROUND(AVG((g.score * 100.0) / g.max_score), 1)
              FROM grades g JOIN students s ON g.student_id = s.id WHERE s.class_id = c.id) AS avg_score,
             (SELECT CASE WHEN COUNT(*) = 0 THEN 100.0
                     ELSE ROUND(SUM(CASE WHEN a.status IN ('Present', 'Late') THEN 100.0 ELSE 0 END) / COUNT(*), 1) END
              FROM attendance a JOIN students s ON a.student_id = s.id WHERE s.class_id = c.id) AS attendance_rate
      FROM classes c
      LEFT JOIN users u ON c.homeroom_teacher_id = u.id
      ORDER BY c.name
    `).all();

    const facultyRows = db.prepare(`
      SELECT id, name, email, subject_specialty, phone
      FROM users WHERE role = 'teacher' ORDER BY name
    `).all();
    const tcStmt = db.prepare(`
      SELECT tc.class_id, c.name AS class_name, tc.subject
      FROM teacher_classes tc JOIN classes c ON tc.class_id = c.id
      WHERE tc.teacher_id = ? ORDER BY c.name
    `);
    const faculty = facultyRows.map((t) => ({
      ...t,
      assigned_classes: tcStmt.all(t.id),
    }));

    const users = db.prepare(`
      SELECT id, name, email, role, subject_specialty, phone, created_at
      FROM users ORDER BY role, name
    `).all();

    res.json({
      metrics: {
        totalStudents,
        totalTeachers,
        totalParents,
        totalClasses,
        schoolAttendanceRate,
        schoolAverageScore,
        pendingLeaveRequests,
        bookedConferences,
      },
      classBreakdown,
      faculty,
      users,
    });
  });

  app.post('/api/admin/classes', requireAuth, requireRole('admin'), (req, res) => {
    const { name, room, homeroom_teacher_id = null } = req.body || {};
    if (!name || !room) {
      return res.status(400).json({ error: 'Class name and room are required' });
    }
    const cleanName = String(name).trim();
    const existing = db.prepare('SELECT id FROM classes WHERE lower(name) = lower(?)').get(cleanName);
    if (existing) {
      return res.status(409).json({ error: 'A class with this name already exists' });
    }
    const teacherId = homeroom_teacher_id ? Number(homeroom_teacher_id) : null;
    if (teacherId) {
      const teacher = db.prepare("SELECT id, subject_specialty FROM users WHERE id = ? AND role = 'teacher'").get(teacherId);
      if (!teacher) return res.status(404).json({ error: 'Selected homeroom teacher not found' });
    }

    const info = db
      .prepare('INSERT INTO classes (name, room, homeroom_teacher_id) VALUES (?, ?, ?)')
      .run(cleanName, String(room).trim(), teacherId);

    if (teacherId) {
      const teacher = db.prepare('SELECT subject_specialty FROM users WHERE id = ?').get(teacherId);
      db.prepare('INSERT OR IGNORE INTO teacher_classes (teacher_id, class_id, subject) VALUES (?, ?, ?)').run(
        teacherId,
        info.lastInsertRowid,
        teacher?.subject_specialty || 'Homeroom'
      );
    }

    const created = db.prepare(`
      SELECT c.*, u.name AS homeroom_teacher_name FROM classes c LEFT JOIN users u ON c.homeroom_teacher_id = u.id WHERE c.id = ?
    `).get(info.lastInsertRowid);
    res.status(201).json({ schoolClass: created });
  });

  app.patch('/api/admin/classes/:id', requireAuth, requireRole('admin'), (req, res) => {
    const classId = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM classes WHERE id = ?').get(classId);
    if (!existing) return res.status(404).json({ error: 'Class not found' });

    const room = req.body?.room !== undefined ? String(req.body.room).trim() : existing.room;
    const homeroomTeacherId =
      req.body?.homeroom_teacher_id !== undefined
        ? (req.body.homeroom_teacher_id ? Number(req.body.homeroom_teacher_id) : null)
        : existing.homeroom_teacher_id;

    if (!room) return res.status(400).json({ error: 'Room cannot be empty' });
    if (homeroomTeacherId) {
      const teacher = db.prepare("SELECT id, subject_specialty FROM users WHERE id = ? AND role = 'teacher'").get(homeroomTeacherId);
      if (!teacher) return res.status(404).json({ error: 'Selected homeroom teacher not found' });
      db.prepare('INSERT OR IGNORE INTO teacher_classes (teacher_id, class_id, subject) VALUES (?, ?, ?)').run(
        homeroomTeacherId,
        classId,
        teacher.subject_specialty || 'Homeroom'
      );
    }

    db.prepare('UPDATE classes SET room = ?, homeroom_teacher_id = ? WHERE id = ?').run(room, homeroomTeacherId, classId);
    const updated = db.prepare(`
      SELECT c.*, u.name AS homeroom_teacher_name FROM classes c LEFT JOIN users u ON c.homeroom_teacher_id = u.id WHERE c.id = ?
    `).get(classId);
    res.json({ schoolClass: updated });
  });

  app.post('/api/admin/teacher-classes', requireAuth, requireRole('admin'), (req, res) => {
    const { teacher_id, class_id, subject = 'General Studies' } = req.body || {};
    if (!teacher_id || !class_id) {
      return res.status(400).json({ error: 'teacher_id and class_id are required' });
    }
    const teacher = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'teacher'").get(Number(teacher_id));
    if (!teacher) return res.status(404).json({ error: 'Teacher not found' });
    const cls = db.prepare('SELECT id FROM classes WHERE id = ?').get(Number(class_id));
    if (!cls) return res.status(404).json({ error: 'Class not found' });

    db.prepare(`
      INSERT INTO teacher_classes (teacher_id, class_id, subject)
      VALUES (?, ?, ?)
      ON CONFLICT(teacher_id, class_id) DO UPDATE SET subject = excluded.subject
    `).run(Number(teacher_id), Number(class_id), String(subject).trim() || 'General Studies');

    res.status(201).json({ ok: true });
  });

  app.delete('/api/admin/teacher-classes', requireAuth, requireRole('admin'), (req, res) => {
    const { teacher_id, class_id } = req.body || {};
    if (!teacher_id || !class_id) {
      return res.status(400).json({ error: 'teacher_id and class_id are required' });
    }
    const info = db
      .prepare('DELETE FROM teacher_classes WHERE teacher_id = ? AND class_id = ?')
      .run(Number(teacher_id), Number(class_id));
    if (info.changes === 0) return res.status(404).json({ error: 'Assignment not found' });
    res.json({ ok: true });
  });

  app.patch('/api/admin/users/:id/role', requireAuth, requireRole('admin'), (req, res) => {
    const targetId = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
    if (!existing) return res.status(404).json({ error: 'User not found' });

    const { role, subject_specialty } = req.body || {};
    if (!['parent', 'teacher', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Role must be parent, teacher, or admin' });
    }

    db.prepare(`
      UPDATE users
      SET role = ?,
          subject_specialty = ?
      WHERE id = ?
    `).run(
      role,
      role === 'teacher'
        ? (subject_specialty ? String(subject_specialty).trim() : existing.subject_specialty || 'Faculty')
        : role === 'admin'
          ? 'Academic Administration'
          : null,
      targetId
    );
    if (role === 'teacher') {
      ensureTeacherHasClasses(targetId);
    }
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
    res.json({ user: sanitizeUser(updated) });
  });

  app.use('/api', (err, _req, res, _next) => {
    const status = typeof err?.status === 'number' ? err.status : 500;
    res.status(status).json({ error: err?.message || 'Internal server error' });
  });

  if (options.serveStatic !== false) {
    const distDir = path.join(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get(/^(?!\/api).*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}
