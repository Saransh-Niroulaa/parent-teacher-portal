import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export function computeLetterGrade(score, maxScore = 100) {
  const pct = (score / maxScore) * 100;
  if (pct >= 93) return 'A';
  if (pct >= 90) return 'A-';
  if (pct >= 87) return 'B+';
  if (pct >= 83) return 'B';
  if (pct >= 80) return 'B-';
  if (pct >= 77) return 'C+';
  if (pct >= 73) return 'C';
  if (pct >= 70) return 'C-';
  if (pct >= 65) return 'D';
  return 'F';
}

export function createDb(dbPath = path.join(process.cwd(), 'data', 'portal.db')) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  seedIfEmpty(db);
  return db;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      clerk_user_id TEXT UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK (role IN ('parent', 'teacher', 'admin')),
      avatar_color TEXT NOT NULL DEFAULT '#1E4D3B',
      subject_specialty TEXT,
      phone TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      room TEXT NOT NULL,
      homeroom_teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS teacher_classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      subject TEXT NOT NULL DEFAULT 'Homeroom',
      UNIQUE(teacher_id, class_id)
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      roll_number TEXT NOT NULL UNIQUE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      dob TEXT NOT NULL,
      house TEXT NOT NULL DEFAULT 'Cedar',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS grades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      assessment_title TEXT NOT NULL,
      term TEXT NOT NULL DEFAULT 'Term 2 · 2026',
      score REAL NOT NULL,
      max_score REAL NOT NULL DEFAULT 100,
      letter_grade TEXT NOT NULL,
      remark TEXT,
      graded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Present', 'Absent', 'Late', 'Excused')),
      note TEXT,
      marked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      UNIQUE(student_id, date)
    );

    CREATE TABLE IF NOT EXISTS leave_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      date_from TEXT NOT NULL,
      date_to TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Declined')),
      teacher_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      due_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assignment_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Completed')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(assignment_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
      body TEXT NOT NULL,
      read_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conference_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      mode TEXT NOT NULL CHECK (mode IN ('In-Person', 'Video Call')),
      location_or_link TEXT NOT NULL,
      booked_by_parent_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
      topic TEXT,
      status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Booked', 'Completed', 'Cancelled')),
      meeting_notes TEXT
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      class_id INTEGER REFERENCES classes(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Normal', 'Important', 'Urgent')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const userCols = db.prepare('PRAGMA table_info(users)').all();
  if (!userCols.some((c) => c.name === 'clerk_user_id')) {
    db.exec('ALTER TABLE users ADD COLUMN clerk_user_id TEXT;');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_clerk_user_id ON users(clerk_user_id);');
}

function seedTeacherClassesIfEmpty(db) {
  const tcCount = db.prepare('SELECT COUNT(*) AS count FROM teacher_classes').get().count;
  if (tcCount > 0) return;

  const classes = db.prepare('SELECT id, name, homeroom_teacher_id FROM classes').all();
  const teachers = db.prepare("SELECT id, email, subject_specialty FROM users WHERE role = 'teacher'").all();
  const insertTc = db.prepare(`
    INSERT OR IGNORE INTO teacher_classes (teacher_id, class_id, subject) VALUES (?, ?, ?)
  `);

  for (const t of teachers) {
    for (const c of classes) {
      const subj =
        t.email === 'j.mercer@atrium.edu'
          ? 'Mathematics'
          : t.email === 'e.rostova@atrium.edu'
            ? 'Natural Sciences'
            : t.email === 's.okafor@atrium.edu'
              ? 'Literature and History'
              : t.subject_specialty || 'Faculty';
      insertTc.run(t.id, c.id, subj);
    }
  }
}

function seedIfEmpty(db) {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (row.count > 0) {
    seedTeacherClassesIfEmpty(db);
    return;
  }

  const defaultPass = '';

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, avatar_color, subject_specialty, phone)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const adminId = insertUser.run(
    'Dr. Claire Vance',
    'admin@atrium.edu',
    defaultPass,
    'admin',
    '#2B3A42',
    'Academic Administration',
    '(555) 201-8800'
  ).lastInsertRowid;

  const teacher1Id = insertUser.run(
    'Mr. Julian Mercer',
    'j.mercer@atrium.edu',
    defaultPass,
    'teacher',
    '#1E4D3B',
    'Mathematics & Homeroom 7B',
    '(555) 201-8812'
  ).lastInsertRowid;

  const teacher2Id = insertUser.run(
    'Ms. Elena Rostova',
    'e.rostova@atrium.edu',
    defaultPass,
    'teacher',
    '#8C3B2B',
    'Natural Sciences & Homeroom 4A',
    '(555) 201-8819'
  ).lastInsertRowid;

  const teacher3Id = insertUser.run(
    'Mr. Samuel Okafor',
    's.okafor@atrium.edu',
    defaultPass,
    'teacher',
    '#3B4D6B',
    'Literature & Humanities',
    '(555) 201-8824'
  ).lastInsertRowid;

  const parent1Id = insertUser.run(
    'Maya Patel',
    'maya.patel@family.org',
    defaultPass,
    'parent',
    '#9A5B25',
    null,
    '(555) 489-1023'
  ).lastInsertRowid;

  const parent2Id = insertUser.run(
    'David Chen',
    'david.chen@family.org',
    defaultPass,
    'parent',
    '#4A5D4E',
    null,
    '(555) 489-7741'
  ).lastInsertRowid;

  const insertClass = db.prepare(`
    INSERT INTO classes (name, room, homeroom_teacher_id) VALUES (?, ?, ?)
  `);
  const class7B = insertClass.run('Grade 7B', 'East Hall · Room 204', teacher1Id).lastInsertRowid;
  const class4A = insertClass.run('Grade 4A', 'Courtyard Wing · Room 108', teacher2Id).lastInsertRowid;

  const insertStudent = db.prepare(`
    INSERT INTO students (name, roll_number, class_id, parent_id, dob, house)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const aaravId = insertStudent.run('Aarav Patel', 'ATR-7B-014', class7B, parent1Id, '2013-05-18', 'Cedar').lastInsertRowid;
  const diyaId = insertStudent.run('Diya Patel', 'ATR-4A-009', class4A, parent1Id, '2016-09-02', 'Maple').lastInsertRowid;
  const lucasId = insertStudent.run('Lucas Chen', 'ATR-7B-006', class7B, parent2Id, '2013-02-11', 'Birch').lastInsertRowid;
  const sofiaId = insertStudent.run('Sofia Chen', 'ATR-4A-012', class4A, parent2Id, '2016-11-24', 'Cedar').lastInsertRowid;

  const insertGrade = db.prepare(`
    INSERT INTO grades (student_id, teacher_id, subject, assessment_title, term, score, max_score, letter_grade, remark, graded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedGrades = [
    [aaravId, teacher1Id, 'Mathematics', 'Linear Equations & Proofs', 'Term 2 · 2026', 94, 100, 'Strong algebraic reasoning; clearly showed multi-step derivations.', '2026-11-28'],
    [aaravId, teacher1Id, 'Mathematics', 'Ratio & Geometry Unit Quiz', 'Term 2 · 2026', 89, 100, 'Solid grasp of congruence; review angle bisector notation.', '2026-11-12'],
    [aaravId, teacher2Id, 'Natural Sciences', 'Cellular Respiration Lab', 'Term 2 · 2026', 91, 100, 'Detailed observation log and thoughtful hypothesis evaluation.', '2026-11-25'],
    [aaravId, teacher3Id, 'Literature', 'Analytical Essay: The Giver', 'Term 2 · 2026', 86, 100, 'Compelling thesis; tighten transitions between body paragraphs.', '2026-11-20'],
    [aaravId, teacher3Id, 'World History', 'Silk Road Trade Portfolio', 'Term 2 · 2026', 95, 100, 'Exemplary primary-source synthesis and cartography.', '2026-11-08'],
    [diyaId, teacher2Id, 'Natural Sciences', 'Ecosystem Diorama & Journal', 'Term 2 · 2026', 96, 100, 'Creative food-web modeling and enthusiastic presentation.', '2026-11-29'],
    [diyaId, teacher1Id, 'Mathematics', 'Fractions & Decimals Checkpoint', 'Term 2 · 2026', 88, 100, 'Accurate conversions; keep practicing mixed-number word problems.', '2026-11-21'],
    [diyaId, teacher3Id, 'Reading & Composition', 'Descriptive Narrative Draft', 'Term 2 · 2026', 92, 100, 'Vivid sensory language and expressive dialogue.', '2026-11-15'],
    [lucasId, teacher1Id, 'Mathematics', 'Linear Equations & Proofs', 'Term 2 · 2026', 84, 100, 'Good progress; double-check sign flips when isolating variables.', '2026-11-28'],
    [lucasId, teacher2Id, 'Natural Sciences', 'Cellular Respiration Lab', 'Term 2 · 2026', 93, 100, 'Excellent experimental controls and graph clarity.', '2026-11-25'],
    [sofiaId, teacher2Id, 'Natural Sciences', 'Ecosystem Diorama & Journal', 'Term 2 · 2026', 90, 100, 'Well-labeled habitats and clear ecological notes.', '2026-11-29'],
  ];

  for (const [sid, tid, subj, title, term, score, max, remark, dt] of seedGrades) {
    insertGrade.run(sid, tid, subj, title, term, score, max, computeLetterGrade(score, max), remark, dt);
  }

  const insertAttendance = db.prepare(`
    INSERT INTO attendance (student_id, date, status, note, marked_by) VALUES (?, ?, ?, ?, ?)
  `);

  const schoolDays = [
    '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21',
    '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28',
    '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04',
  ];

  schoolDays.forEach((d, idx) => {
    // Aarav: 12 Present, 1 Late, 1 Excused
    const aaravStatus = idx === 4 ? 'Late' : idx === 9 ? 'Excused' : 'Present';
    const aaravNote = idx === 4 ? 'Arrived 10 mins late (bus delay)' : idx === 9 ? 'Dental checkup (parent note)' : null;
    insertAttendance.run(aaravId, d, aaravStatus, aaravNote, teacher1Id);

    // Diya: 13 Present, 1 Absent
    const diyaStatus = idx === 7 ? 'Absent' : 'Present';
    const diyaNote = idx === 7 ? 'Seasonal cold' : null;
    insertAttendance.run(diyaId, d, diyaStatus, diyaNote, teacher2Id);

    // Lucas: all present except 1 late
    insertAttendance.run(lucasId, d, idx === 2 ? 'Late' : 'Present', idx === 2 ? 'Traffic delay' : null, teacher1Id);
    // Sofia: all present
    insertAttendance.run(sofiaId, d, 'Present', null, teacher2Id);
  });

  db.prepare(`
    INSERT INTO leave_requests (student_id, parent_id, date_from, date_to, reason, status, teacher_note)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    aaravId,
    parent1Id,
    '2026-12-10',
    '2026-12-11',
    'Family travel to attend regional music recital.',
    'Pending',
    null
  );

  const insertAssignment = db.prepare(`
    INSERT INTO assignments (class_id, teacher_id, subject, title, description, due_date)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const asg1 = insertAssignment.run(
    class7B,
    teacher1Id,
    'Mathematics',
    'Problem Set 6: Graphing Slope-Intercept Form',
    'Complete exercises 1 to 14 on page 118. Plot all linear graphs on grid paper with labeled intercepts.',
    '2026-12-08'
  ).lastInsertRowid;

  const asg2 = insertAssignment.run(
    class7B,
    teacher3Id,
    'Literature',
    'Chapter 12 to 15 Seminar Reflection',
    'Write a 350-word response examining how memory shapes community rules in the novel.',
    '2026-12-10'
  ).lastInsertRowid;

  const asg3 = insertAssignment.run(
    class7B,
    teacher2Id,
    'Natural Sciences',
    'Microscopy Sketchbook: Plant vs Animal Cells',
    'Label organelles observed in Tuesday lab and summarize two structural differences.',
    '2026-12-06'
  ).lastInsertRowid;

  const asg4 = insertAssignment.run(
    class4A,
    teacher2Id,
    'Natural Sciences',
    'Backyard Leaf & Weather Observation Log',
    'Record daily morning temperature and collect three pressed leaf specimens with species notes.',
    '2026-12-09'
  ).lastInsertRowid;

  const insertSub = db.prepare(`
    INSERT INTO assignment_submissions (assignment_id, student_id, status) VALUES (?, ?, ?)
  `);
  insertSub.run(asg1, aaravId, 'Pending');
  insertSub.run(asg2, aaravId, 'Pending');
  insertSub.run(asg3, aaravId, 'Completed');
  insertSub.run(asg4, diyaId, 'Pending');

  const insertMsg = db.prepare(`
    INSERT INTO messages (sender_id, receiver_id, student_id, body, read_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertMsg.run(
    teacher1Id,
    parent1Id,
    aaravId,
    'Hello Maya! Aarav had an impressive week in Mathematics. His derivation on the linear equations quiz was among the clearest in 7B.',
    '2026-12-02 15:10:00',
    '2026-12-02 14:40:00'
  );
  insertMsg.run(
    parent1Id,
    teacher1Id,
    aaravId,
    'Thank you so much, Mr. Mercer! He really enjoyed working on the graphing proofs at home. Also, I submitted a leave note for Dec 10 to 11. Could we grab any worksheets in advance?',
    '2026-12-02 16:05:00',
    '2026-12-02 15:52:00'
  );
  insertMsg.run(
    teacher1Id,
    parent1Id,
    aaravId,
    'Of course! I will prepare the Problem Set 7 packet by Monday so Aarav can stay ahead without stress.',
    null,
    '2026-12-03 09:15:00'
  );
  insertMsg.run(
    teacher2Id,
    parent1Id,
    diyaId,
    'Hi Maya, Diya did a wonderful job presenting her woodland ecosystem diorama today! Please remind her to bring her observation notebook tomorrow.',
    null,
    '2026-12-04 11:20:00'
  );

  const insertSlot = db.prepare(`
    INSERT INTO conference_slots (teacher_id, date, start_time, end_time, mode, location_or_link, booked_by_parent_id, student_id, topic, status, meeting_notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertSlot.run(
    teacher1Id,
    '2026-12-09',
    '15:30',
    '15:50',
    'In-Person',
    'East Hall · Room 204',
    parent1Id,
    aaravId,
    'Mid-term Algebra progress & honors math placement',
    'Booked',
    null
  );
  insertSlot.run(
    teacher1Id,
    '2026-12-09',
    '16:00',
    '16:20',
    'Video Call',
    'https://meet.atrium.edu/mercer-7b',
    null,
    null,
    null,
    'Available',
    null
  );
  insertSlot.run(
    teacher1Id,
    '2026-12-11',
    '15:00',
    '15:20',
    'In-Person',
    'East Hall · Room 204',
    null,
    null,
    null,
    'Available',
    null
  );
  insertSlot.run(
    teacher2Id,
    '2026-12-10',
    '15:40',
    '16:00',
    'Video Call',
    'https://meet.atrium.edu/rostova-sci',
    null,
    null,
    null,
    'Available',
    null
  );
  insertSlot.run(
    teacher3Id,
    '2026-12-12',
    '14:30',
    '14:50',
    'In-Person',
    'Library Seminar Room B',
    null,
    null,
    null,
    'Available',
    null
  );

  const insertAnnouncement = db.prepare(`
    INSERT INTO announcements (author_id, class_id, title, body, priority, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertAnnouncement.run(
    adminId,
    null,
    'Winter Academic Showcase and Art Walk, Dec 18',
    'Families are warmly invited to the Atrium Commons from 4:00 PM to 6:30 PM on Friday, December 18 for student science exhibitions, choral performances, and open classrooms.',
    'Important',
    '2026-12-03 08:30:00'
  );
  insertAnnouncement.run(
    teacher1Id,
    class7B,
    'Grade 7B Geometry Compass & Protractor Check',
    'Please ensure all Grade 7B learners bring a metal compass and clear protractor starting Monday for our geometric constructions unit.',
    'Normal',
    '2026-12-04 09:00:00'
  );
  insertAnnouncement.run(
    adminId,
    null,
    'Early Dismissal Notice: Staff Curriculum Workshop',
    'School will dismiss at 1:15 PM on Wednesday, December 16. After-school study club remains open until 4:30 PM for registered students.',
    'Urgent',
    '2026-12-01 10:15:00'
  );

  seedTeacherClassesIfEmpty(db);
}

