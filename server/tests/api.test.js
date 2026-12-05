import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDb } from '../db.js';
import { createApp } from '../app.js';

let server;
let baseUrl;
let db;

const TEST_IDENTITIES = {
  'token-parent': {
    clerkUserId: 'user_clerk_parent_1',
    email: 'maya.patel@family.org',
    name: 'Maya Patel',
  },
  'token-teacher': {
    clerkUserId: 'user_clerk_teacher_1',
    email: 'j.mercer@atrium.edu',
    name: 'Mr. Julian Mercer',
  },
  'token-admin': {
    clerkUserId: 'user_clerk_admin_1',
    email: 'admin@atrium.edu',
    name: 'Dr. Claire Vance',
  },
  'token-new-user': {
    clerkUserId: 'user_clerk_new_1',
    email: 'new.faculty@atrium.edu',
    name: 'New Faculty',
  },
  'token-parent-linker': {
    clerkUserId: 'user_clerk_parent_linker',
    email: 'linker.parent@family.org',
    name: 'Linker Parent',
  },
};

async function api(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  return { status: res.status, data };
}

before(async () => {
  db = createDb(':memory:');
  const app = createApp(db, {
    serveStatic: false,
    resolveAuth: (req) => {
      const auth = req.headers.authorization || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
      return token ? TEST_IDENTITIES[token] || null : null;
    },
  });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});

describe('Parent-Teacher Portal API (Clerk Integration)', () => {
  const parentHeader = { Authorization: 'Bearer token-parent' };
  const teacherHeader = { Authorization: 'Bearer token-teacher' };
  const adminHeader = { Authorization: 'Bearer token-admin' };
  const newUserHeader = { Authorization: 'Bearer token-new-user' };
  let parentBootstrap;

  it('rejects unauthenticated requests to protected endpoints', async () => {
    const res = await api('/api/portal/bootstrap');
    assert.equal(res.status, 401);
  });

  it('links Clerk identities to seeded parent, teacher, and admin accounts', async () => {
    const pRes = await api('/api/auth/me', { headers: parentHeader });
    assert.equal(pRes.status, 200);
    assert.equal(pRes.data.user.role, 'parent');
    assert.equal(pRes.data.user.clerk_user_id, 'user_clerk_parent_1');

    const tRes = await api('/api/auth/me', { headers: teacherHeader });
    assert.equal(tRes.status, 200);
    assert.equal(tRes.data.user.role, 'teacher');

    const aRes = await api('/api/auth/me', { headers: adminHeader });
    assert.equal(aRes.status, 200);
    assert.equal(aRes.data.user.role, 'admin');
  });

  it('provisions a brand-new Clerk user and allows role switching between parent and teacher', async () => {
    const meRes = await api('/api/auth/me', { headers: newUserHeader });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.role, 'parent');

    const bootAsNewParent = await api('/api/portal/bootstrap', { headers: newUserHeader });
    assert.equal(bootAsNewParent.status, 200);
    assert.equal(bootAsNewParent.data.students.length, 0);

    const badLink = await api('/api/parent/link-student', {
      method: 'POST',
      headers: newUserHeader,
      body: JSON.stringify({ roll_number: 'ATR-7B-014', dob: '1999-01-01' }),
    });
    assert.equal(badLink.status, 404);

    const roleRes = await api('/api/auth/role', {
      method: 'POST',
      headers: newUserHeader,
      body: JSON.stringify({ role: 'teacher', subject_specialty: 'Art History' }),
    });
    assert.equal(roleRes.status, 200);
    assert.equal(roleRes.data.user.role, 'teacher');
    assert.equal(roleRes.data.user.subject_specialty, 'Art History');

    const newClassRes = await api('/api/teacher/classes', {
      method: 'POST',
      headers: newUserHeader,
      body: JSON.stringify({ name: 'Grade 8C', room: 'Studio 3', subject: 'Art History' }),
    });
    assert.equal(newClassRes.status, 201);
    assert.equal(newClassRes.data.schoolClass.name, 'Grade 8C');

    // Enroll a student into Grade 8C as the teacher, then remove them
    const adminBoot = await api('/api/portal/bootstrap', { headers: adminHeader });
    const stCreate = await api('/api/students', {
      method: 'POST',
      headers: newUserHeader,
      body: JSON.stringify({
        name: 'Temp Art Student',
        roll_number: 'ATR-8C-001',
        class_id: newClassRes.data.schoolClass.id,
        parent_id: adminBoot.data.parents[0].id,
        dob: '2012-09-09',
      }),
    });
    assert.equal(stCreate.status, 201);

    // Seeded teacher does NOT teach Grade 8C -> 403
    const otherTeacherForbidden = await api(`/api/students/${stCreate.data.student.id}/summary`, {
      headers: teacherHeader,
    });
    assert.equal(otherTeacherForbidden.status, 403);

    const stDel = await api(`/api/students/${stCreate.data.student.id}`, {
      method: 'DELETE',
      headers: newUserHeader,
    });
    assert.equal(stDel.status, 200);

    const removeClass = await api(`/api/teacher/classes/${newClassRes.data.schoolClass.id}`, {
      method: 'DELETE',
      headers: newUserHeader,
    });
    assert.equal(removeClass.status, 200);
  });

  it('allows a new parent to link a child by roll number and date of birth', async () => {
    const linkHeader = { Authorization: 'Bearer token-parent-linker' };
    const appRes = await api('/api/auth/me', { headers: linkHeader });
    assert.equal(appRes.status, 200);

    const adminBoot = await api('/api/portal/bootstrap', { headers: adminHeader });
    const unlinkedEnroll = await api('/api/admin/students', {
      method: 'POST',
      headers: adminHeader,
      body: JSON.stringify({
        name: 'Maya Jr Test',
        roll_number: 'ATR-4A-777',
        class_id: adminBoot.data.classes[0].id,
        parent_id: adminBoot.data.parents[0].id,
        dob: '2016-03-14',
        house: 'Maple',
      }),
    });
    assert.equal(unlinkedEnroll.status, 201);

    const linkOk = await api('/api/parent/link-student', {
      method: 'POST',
      headers: linkHeader,
      body: JSON.stringify({ roll_number: 'ATR-4A-777', dob: '2016-03-14' }),
    });
    assert.equal(linkOk.status, 200);
    assert.equal(linkOk.data.student.name, 'Maya Jr Test');

    const bootAfterLink = await api('/api/portal/bootstrap', { headers: linkHeader });
    assert.equal(bootAfterLink.data.students.length, 1);
    assert.equal(bootAfterLink.data.students[0].name, 'Maya Jr Test');
  });

  it('scopes parent bootstrap to only their own children', async () => {
    const res = await api('/api/portal/bootstrap', { headers: parentHeader });
    assert.equal(res.status, 200);
    parentBootstrap = res.data;
    assert.equal(parentBootstrap.students.length, 2);
    const names = parentBootstrap.students.map((s) => s.name);
    assert.ok(names.includes('Aarav Patel'));
    assert.ok(names.includes('Diya Patel'));
    assert.ok(!names.includes('Lucas Chen'));
  });

  it('blocks a parent from accessing another family student summary', async () => {
    const allRes = await api('/api/portal/bootstrap', { headers: teacherHeader });
    const lucas = allRes.data.students.find((s) => s.name === 'Lucas Chen');
    assert.ok(lucas);

    const forbidden = await api(`/api/students/${lucas.id}/summary`, { headers: parentHeader });
    assert.equal(forbidden.status, 403);
  });

  it('allows teacher to post a grade and parent to see updated summary', async () => {
    const aarav = parentBootstrap.students.find((s) => s.name === 'Aarav Patel');
    const gradeRes = await api('/api/grades', {
      method: 'POST',
      headers: teacherHeader,
      body: JSON.stringify({
        student_id: aarav.id,
        subject: 'Mathematics',
        assessment_title: 'Integration Verification Quiz',
        score: 97,
        max_score: 100,
        remark: 'Outstanding precision',
      }),
    });
    assert.equal(gradeRes.status, 201);
    assert.equal(gradeRes.data.grade.letter_grade, 'A');

    const parentPostForbidden = await api('/api/grades', {
      method: 'POST',
      headers: parentHeader,
      body: JSON.stringify({
        student_id: aarav.id,
        subject: 'Mathematics',
        assessment_title: 'Unauthorized',
        score: 100,
      }),
    });
    assert.equal(parentPostForbidden.status, 403);

    const sumRes = await api(`/api/students/${aarav.id}/summary`, { headers: parentHeader });
    assert.equal(sumRes.status, 200);
    assert.ok(sumRes.data.grades.some((g) => g.assessment_title === 'Integration Verification Quiz'));
  });

  it('supports parent leave submission and teacher approval', async () => {
    const diya = parentBootstrap.students.find((s) => s.name === 'Diya Patel');
    const createLeave = await api('/api/leave-requests', {
      method: 'POST',
      headers: parentHeader,
      body: JSON.stringify({
        student_id: diya.id,
        date_from: '2026-12-18',
        date_to: '2026-12-18',
        reason: 'Doctor appointment',
      }),
    });
    assert.equal(createLeave.status, 201);
    assert.equal(createLeave.data.leaveRequest.status, 'Pending');

    const approveLeave = await api(`/api/leave-requests/${createLeave.data.leaveRequest.id}`, {
      method: 'PATCH',
      headers: teacherHeader,
      body: JSON.stringify({ status: 'Approved', teacher_note: 'Excused' }),
    });
    assert.equal(approveLeave.status, 200);
    assert.equal(approveLeave.data.leaveRequest.status, 'Approved');

    // Approving leave automatically creates an Excused attendance record for 2026-12-18
    const attAfterApprove = await api(`/api/attendance?class_id=${diya.class_id}&date=2026-12-18`, {
      headers: teacherHeader,
    });
    assert.equal(attAfterApprove.status, 200);
    const excusedRow = attAfterApprove.data.records.find((r) => r.student_id === diya.id);
    assert.ok(excusedRow);
    assert.equal(excusedRow.status, 'Excused');
  });

  it('supports conference booking and prevents double-booking', async () => {
    const listRes = await api('/api/conferences', { headers: parentHeader });
    const openSlot = listRes.data.slots.find((s) => s.status === 'Available');
    assert.ok(openSlot);

    const aarav = parentBootstrap.students[0];
    const bookRes = await api(`/api/conferences/${openSlot.id}/book`, {
      method: 'POST',
      headers: parentHeader,
      body: JSON.stringify({ student_id: aarav.id, topic: 'Winter term check-in' }),
    });
    assert.equal(bookRes.status, 200);
    assert.equal(bookRes.data.slot.status, 'Booked');

    const doubleBook = await api(`/api/conferences/${openSlot.id}/book`, {
      method: 'POST',
      headers: parentHeader,
      body: JSON.stringify({ student_id: aarav.id, topic: 'Duplicate' }),
    });
    assert.equal(doubleBook.status, 409);
  });

  it('supports direct messaging and admin student enrollment', async () => {
    const teacher = parentBootstrap.teachers[0];
    const msgRes = await api('/api/messages', {
      method: 'POST',
      headers: parentHeader,
      body: JSON.stringify({
        receiver_id: teacher.id,
        student_id: parentBootstrap.students[0].id,
        body: 'Looking forward to our conference!',
      }),
    });
    assert.equal(msgRes.status, 201);

    const adminBoot = await api('/api/portal/bootstrap', { headers: adminHeader });
    const enrollRes = await api('/api/admin/students', {
      method: 'POST',
      headers: adminHeader,
      body: JSON.stringify({
        name: 'Elena Brooks',
        roll_number: 'ATR-7B-099',
        class_id: adminBoot.data.classes[0].id,
        parent_id: adminBoot.data.parents[0].id,
        dob: '2013-08-19',
        house: 'Birch',
      }),
    });
    assert.equal(enrollRes.status, 201);
    assert.equal(enrollRes.data.student.name, 'Elena Brooks');

    const badEnroll = await api('/api/admin/students', {
      method: 'POST',
      headers: adminHeader,
      body: JSON.stringify({
        name: 'Bad Student',
        roll_number: 'ATR-BAD-001',
        class_id: 99999,
        parent_id: adminBoot.data.parents[0].id,
        dob: '2013-08-19',
      }),
    });
    assert.equal(badEnroll.status, 404);
  });

  it('supports grade update, attendance lookup, leave date validation, and resource deletions', async () => {
    const aarav = parentBootstrap.students.find((s) => s.name === 'Aarav Patel');

    const sumBefore = await api(`/api/students/${aarav.id}/summary`, { headers: parentHeader });
    const gradeId = sumBefore.data.grades[0].id;
    const patchRes = await api(`/api/grades/${gradeId}`, {
      method: 'PATCH',
      headers: teacherHeader,
      body: JSON.stringify({ score: 82, remark: 'Updated after review' }),
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.data.grade.score, 82);
    assert.equal(patchRes.data.grade.letter_grade, 'B-');

    const badLeave = await api('/api/leave-requests', {
      method: 'POST',
      headers: parentHeader,
      body: JSON.stringify({
        student_id: aarav.id,
        date_from: '2026-12-20',
        date_to: '2026-12-10',
        reason: 'Invalid range',
      }),
    });
    assert.equal(badLeave.status, 400);

    const attGet = await api(`/api/attendance?class_id=${aarav.class_id}&date=2026-12-04`, {
      headers: teacherHeader,
    });
    assert.equal(attGet.status, 200);
    assert.ok(Array.isArray(attGet.data.records));
    assert.ok(attGet.data.records.length >= 1);

    const bulkRoll = await api('/api/attendance', {
      method: 'POST',
      headers: teacherHeader,
      body: JSON.stringify({
        date: '2026-12-19',
        records: [{ student_id: aarav.id, status: 'Late', note: 'Bus arrived late' }],
      }),
    });
    assert.equal(bulkRoll.status, 200);
    assert.equal(bulkRoll.data.count, 1);

    const asgRes = await api('/api/assignments', {
      method: 'POST',
      headers: teacherHeader,
      body: JSON.stringify({
        class_id: aarav.class_id,
        subject: 'Mathematics',
        title: 'Temp Practice Sheet',
        description: 'Review exercises',
        due_date: '2026-12-22',
      }),
    });
    assert.equal(asgRes.status, 201);
    const delAsg = await api(`/api/assignments/${asgRes.data.assignment.id}`, {
      method: 'DELETE',
      headers: teacherHeader,
    });
    assert.equal(delAsg.status, 200);

    const badSlotRes = await api('/api/conferences', {
      method: 'POST',
      headers: teacherHeader,
      body: JSON.stringify({
        date: '2026-12-21',
        start_time: '16:00',
        end_time: '15:20',
        mode: 'In-Person',
        location_or_link: 'Room 204',
      }),
    });
    assert.equal(badSlotRes.status, 400);

    const slotRes = await api('/api/conferences', {
      method: 'POST',
      headers: teacherHeader,
      body: JSON.stringify({
        date: '2026-12-21',
        start_time: '15:00',
        end_time: '15:20',
        mode: 'In-Person',
        location_or_link: 'Room 204',
      }),
    });
    assert.equal(slotRes.status, 201);

    const completeAvailable = await api(`/api/conferences/${slotRes.data.slot.id}/status`, {
      method: 'PATCH',
      headers: teacherHeader,
      body: JSON.stringify({ action: 'complete' }),
    });
    assert.equal(completeAvailable.status, 409);

    const delSlot = await api(`/api/conferences/${slotRes.data.slot.id}`, {
      method: 'DELETE',
      headers: teacherHeader,
    });
    assert.equal(delSlot.status, 200);

    const annRes = await api('/api/announcements', {
      method: 'POST',
      headers: teacherHeader,
      body: JSON.stringify({
        class_id: aarav.class_id,
        title: 'Temporary Notice',
        body: 'Will be deleted in test',
        priority: 'Normal',
      }),
    });
    assert.equal(annRes.status, 201);
    const delAnn = await api(`/api/announcements/${annRes.data.announcement.id}`, {
      method: 'DELETE',
      headers: teacherHeader,
    });
    assert.equal(delAnn.status, 200);
  });

  it('supports dedicated admin dashboard overview, class/faculty management, user role updates, and role switching to admin', async () => {
    const parentDenied = await api('/api/admin/overview', { headers: parentHeader });
    assert.equal(parentDenied.status, 403);

    const teacherDenied = await api('/api/admin/overview', { headers: teacherHeader });
    assert.equal(teacherDenied.status, 403);

    const overviewRes = await api('/api/admin/overview', { headers: adminHeader });
    assert.equal(overviewRes.status, 200);
    assert.ok(overviewRes.data.metrics.totalStudents >= 4);
    assert.ok(overviewRes.data.classBreakdown.length >= 2);
    assert.ok(overviewRes.data.faculty.length >= 3);
    assert.ok(overviewRes.data.users.length >= 6);

    const teacher = overviewRes.data.faculty[0];
    const createdClass = await api('/api/admin/classes', {
      method: 'POST',
      headers: adminHeader,
      body: JSON.stringify({
        name: 'Grade 9A',
        room: 'Room 401',
        homeroom_teacher_id: teacher.id,
      }),
    });
    assert.equal(createdClass.status, 201);
    const newClassId = createdClass.data.schoolClass.id;
    assert.equal(createdClass.data.schoolClass.homeroom_teacher_name, teacher.name);

    const dupClass = await api('/api/admin/classes', {
      method: 'POST',
      headers: adminHeader,
      body: JSON.stringify({ name: 'Grade 9A', room: 'Room 402' }),
    });
    assert.equal(dupClass.status, 409);

    const updatedClass = await api(`/api/admin/classes/${newClassId}`, {
      method: 'PATCH',
      headers: adminHeader,
      body: JSON.stringify({ room: 'Room 405', homeroom_teacher_id: teacher.id }),
    });
    assert.equal(updatedClass.status, 200);
    assert.equal(updatedClass.data.schoolClass.room, 'Room 405');

    const secondTeacher = overviewRes.data.faculty[1];
    const assignRes = await api('/api/admin/teacher-classes', {
      method: 'POST',
      headers: adminHeader,
      body: JSON.stringify({
        teacher_id: secondTeacher.id,
        class_id: newClassId,
        subject: 'Physics',
      }),
    });
    assert.equal(assignRes.status, 201);

    const unassignRes = await api('/api/admin/teacher-classes', {
      method: 'DELETE',
      headers: adminHeader,
      body: JSON.stringify({
        teacher_id: secondTeacher.id,
        class_id: newClassId,
      }),
    });
    assert.equal(unassignRes.status, 200);

    const newUserTarget = overviewRes.data.users.find((u) => u.email === 'new.faculty@atrium.edu');
    assert.ok(newUserTarget);
    const rolePatch = await api(`/api/admin/users/${newUserTarget.id}/role`, {
      method: 'PATCH',
      headers: adminHeader,
      body: JSON.stringify({ role: 'teacher', subject_specialty: 'Music' }),
    });
    assert.equal(rolePatch.status, 200);
    assert.equal(rolePatch.data.user.role, 'teacher');

    // Verify self-service role switcher supports switching into and out of Admin view
    const switchToAdmin = await api('/api/auth/role', {
      method: 'POST',
      headers: newUserHeader,
      body: JSON.stringify({ role: 'admin' }),
    });
    assert.equal(switchToAdmin.status, 200);
    assert.equal(switchToAdmin.data.user.role, 'admin');

    const newUserAdminOverview = await api('/api/admin/overview', { headers: newUserHeader });
    assert.equal(newUserAdminOverview.status, 200);

    const switchBack = await api('/api/auth/role', {
      method: 'POST',
      headers: newUserHeader,
      body: JSON.stringify({ role: 'parent' }),
    });
    assert.equal(switchBack.status, 200);
    assert.equal(switchBack.data.user.role, 'parent');
  });
});
