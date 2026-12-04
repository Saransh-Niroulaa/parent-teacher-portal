import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDb } from '../db.js';
import { createApp } from '../app.js';

let server;
let baseUrl;
let db;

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
  const app = createApp(db, { serveStatic: false });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});

describe('Parent-Teacher Portal API', () => {
  let parentToken;
  let teacherToken;
  let adminToken;
  let parentBootstrap;

  it('rejects unauthenticated requests to protected endpoints', async () => {
    const res = await api('/api/portal/bootstrap');
    assert.equal(res.status, 401);
  });

  it('authenticates seeded parent, teacher, and admin accounts', async () => {
    const pRes = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'maya.patel@family.org', password: 'Portal@2026' }),
    });
    assert.equal(pRes.status, 200);
    assert.equal(pRes.data.user.role, 'parent');
    parentToken = pRes.data.token;

    const tRes = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'j.mercer@atrium.edu', password: 'Portal@2026' }),
    });
    assert.equal(tRes.status, 200);
    assert.equal(tRes.data.user.role, 'teacher');
    teacherToken = tRes.data.token;

    const aRes = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@atrium.edu', password: 'Portal@2026' }),
    });
    assert.equal(aRes.status, 200);
    assert.equal(aRes.data.user.role, 'admin');
    adminToken = aRes.data.token;
  });

  it('scopes parent bootstrap to only their own children', async () => {
    const res = await api('/api/portal/bootstrap', {
      headers: { Authorization: `Bearer ${parentToken}` },
    });
    assert.equal(res.status, 200);
    parentBootstrap = res.data;
    assert.equal(parentBootstrap.students.length, 2);
    const names = parentBootstrap.students.map((s) => s.name);
    assert.ok(names.includes('Aarav Patel'));
    assert.ok(names.includes('Diya Patel'));
    assert.ok(!names.includes('Lucas Chen'));
  });

  it('blocks a parent from accessing another family student summary', async () => {
    const allRes = await api('/api/portal/bootstrap', {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    const lucas = allRes.data.students.find((s) => s.name === 'Lucas Chen');
    assert.ok(lucas);

    const forbidden = await api(`/api/students/${lucas.id}/summary`, {
      headers: { Authorization: `Bearer ${parentToken}` },
    });
    assert.equal(forbidden.status, 403);
  });

  it('allows teacher to post a grade and parent to see updated summary', async () => {
    const aarav = parentBootstrap.students.find((s) => s.name === 'Aarav Patel');
    const gradeRes = await api('/api/grades', {
      method: 'POST',
      headers: { Authorization: `Bearer ${teacherToken}` },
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
      headers: { Authorization: `Bearer ${parentToken}` },
      body: JSON.stringify({
        student_id: aarav.id,
        subject: 'Mathematics',
        assessment_title: 'Unauthorized',
        score: 100,
      }),
    });
    assert.equal(parentPostForbidden.status, 403);

    const sumRes = await api(`/api/students/${aarav.id}/summary`, {
      headers: { Authorization: `Bearer ${parentToken}` },
    });
    assert.equal(sumRes.status, 200);
    assert.ok(sumRes.data.grades.some((g) => g.assessment_title === 'Integration Verification Quiz'));
  });

  it('supports parent leave submission and teacher approval', async () => {
    const diya = parentBootstrap.students.find((s) => s.name === 'Diya Patel');
    const createLeave = await api('/api/leave-requests', {
      method: 'POST',
      headers: { Authorization: `Bearer ${parentToken}` },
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
      headers: { Authorization: `Bearer ${teacherToken}` },
      body: JSON.stringify({ status: 'Approved', teacher_note: 'Excused' }),
    });
    assert.equal(approveLeave.status, 200);
    assert.equal(approveLeave.data.leaveRequest.status, 'Approved');
  });

  it('supports conference booking and prevents double-booking', async () => {
    const listRes = await api('/api/conferences', {
      headers: { Authorization: `Bearer ${parentToken}` },
    });
    const openSlot = listRes.data.slots.find((s) => s.status === 'Available');
    assert.ok(openSlot);

    const aarav = parentBootstrap.students[0];
    const bookRes = await api(`/api/conferences/${openSlot.id}/book`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${parentToken}` },
      body: JSON.stringify({ student_id: aarav.id, topic: 'Winter term check-in' }),
    });
    assert.equal(bookRes.status, 200);
    assert.equal(bookRes.data.slot.status, 'Booked');

    const doubleBook = await api(`/api/conferences/${openSlot.id}/book`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${parentToken}` },
      body: JSON.stringify({ student_id: aarav.id, topic: 'Duplicate' }),
    });
    assert.equal(doubleBook.status, 409);
  });

  it('supports direct messaging and admin student enrollment', async () => {
    const teacher = parentBootstrap.teachers[0];
    const msgRes = await api('/api/messages', {
      method: 'POST',
      headers: { Authorization: `Bearer ${parentToken}` },
      body: JSON.stringify({
        receiver_id: teacher.id,
        student_id: parentBootstrap.students[0].id,
        body: 'Looking forward to our conference!',
      }),
    });
    assert.equal(msgRes.status, 201);

    const adminBoot = await api('/api/portal/bootstrap', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const enrollRes = await api('/api/admin/students', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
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
      headers: { Authorization: `Bearer ${adminToken}` },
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

    // Update grade
    const sumBefore = await api(`/api/students/${aarav.id}/summary`, {
      headers: { Authorization: `Bearer ${parentToken}` },
    });
    const gradeId = sumBefore.data.grades[0].id;
    const patchRes = await api(`/api/grades/${gradeId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${teacherToken}` },
      body: JSON.stringify({ score: 82, remark: 'Updated after review' }),
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.data.grade.score, 82);
    assert.equal(patchRes.data.grade.letter_grade, 'B-');

    // Invalid leave date range
    const badLeave = await api('/api/leave-requests', {
      method: 'POST',
      headers: { Authorization: `Bearer ${parentToken}` },
      body: JSON.stringify({
        student_id: aarav.id,
        date_from: '2026-12-20',
        date_to: '2026-12-10',
        reason: 'Invalid range',
      }),
    });
    assert.equal(badLeave.status, 400);

    // Attendance class/date lookup
    const attGet = await api(`/api/attendance?class_id=${aarav.class_id}&date=2026-12-04`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(attGet.status, 200);
    assert.ok(Array.isArray(attGet.data.records));
    assert.ok(attGet.data.records.length >= 1);

    // Create & delete assignment
    const asgRes = await api('/api/assignments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${teacherToken}` },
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
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(delAsg.status, 200);

    // Create & delete open conference slot
    const slotRes = await api('/api/conferences', {
      method: 'POST',
      headers: { Authorization: `Bearer ${teacherToken}` },
      body: JSON.stringify({
        date: '2026-12-21',
        start_time: '15:00',
        end_time: '15:20',
        mode: 'In-Person',
        location_or_link: 'Room 204',
      }),
    });
    assert.equal(slotRes.status, 201);
    const delSlot = await api(`/api/conferences/${slotRes.data.slot.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(delSlot.status, 200);

    // Create & delete announcement
    const annRes = await api('/api/announcements', {
      method: 'POST',
      headers: { Authorization: `Bearer ${teacherToken}` },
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
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(delAnn.status, 200);
  });
});

