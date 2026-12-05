import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { AdminOverview, Announcement, LeaveRequest, User, UserRole } from '../types';
import { CheckIcon, CloseIcon, PlusIcon, TrashIcon } from './Icons';

interface AdminDashboardTabProps {
  currentUser: User;
  announcements: Announcement[];
  onSelectClass: (classId: number) => void;
  onNavigate: (tab: 'grades' | 'attendance' | 'assignments' | 'messages' | 'conferences' | 'directory') => void;
  onRefreshBootstrap: () => Promise<unknown>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const AdminDashboardTab: React.FC<AdminDashboardTabProps> = ({
  currentUser,
  announcements,
  onSelectClass,
  onNavigate,
  onRefreshBootstrap,
  onNotify,
}) => {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);

  // Create class form
  const [showCreateClass, setShowCreateClass] = useState(false);
  const [className, setClassName] = useState('');
  const [classRoom, setClassRoom] = useState('');
  const [homeroomId, setHomeroomId] = useState<string>('');
  const [savingClass, setSavingClass] = useState(false);

  // Assign teacher to class form
  const [assignTeacherId, setAssignTeacherId] = useState<string>('');
  const [assignClassId, setAssignClassId] = useState<string>('');
  const [assignSubject, setAssignSubject] = useState('');
  const [assigning, setAssigning] = useState(false);

  const loadAdminData = useCallback(async () => {
    const [overviewRes, leavesRes] = await Promise.all([
      apiRequest<AdminOverview>('/api/admin/overview'),
      apiRequest<{ leaveRequests: LeaveRequest[] }>('/api/leave-requests'),
    ]);
    setData(overviewRes);
    setLeaveRequests(leavesRes.leaveRequests);
    setAssignTeacherId((prev) => prev || String(overviewRes.faculty[0]?.id || ''));
    setAssignClassId((prev) => prev || String(overviewRes.classBreakdown[0]?.id || ''));
  }, []);

  useEffect(() => {
    setLoading(true);
    loadAdminData()
      .catch((err) => {
        onNotify(err instanceof Error ? err.message : 'Unable to load admin overview', true);
      })
      .finally(() => setLoading(false));
  }, [loadAdminData, onNotify]);

  const refreshEverything = async () => {
    await Promise.all([loadAdminData(), onRefreshBootstrap()]);
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingClass(true);
    try {
      await apiRequest('/api/admin/classes', {
        method: 'POST',
        body: JSON.stringify({
          name: className,
          room: classRoom,
          homeroom_teacher_id: homeroomId ? Number(homeroomId) : null,
        }),
      });
      setClassName('');
      setClassRoom('');
      setHomeroomId('');
      setShowCreateClass(false);
      onNotify(`Created class ${className}`);
      await refreshEverything();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create class', true);
    } finally {
      setSavingClass(false);
    }
  };

  const handleChangeHomeroom = async (classId: number, teacherIdStr: string) => {
    try {
      await apiRequest(`/api/admin/classes/${classId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          homeroom_teacher_id: teacherIdStr ? Number(teacherIdStr) : null,
        }),
      });
      onNotify('Homeroom teacher updated');
      await refreshEverything();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update class', true);
    }
  };

  const handleAssignTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTeacherId || !assignClassId) return;
    setAssigning(true);
    try {
      await apiRequest('/api/admin/teacher-classes', {
        method: 'POST',
        body: JSON.stringify({
          teacher_id: Number(assignTeacherId),
          class_id: Number(assignClassId),
          subject: assignSubject.trim() || 'General Studies',
        }),
      });
      setAssignSubject('');
      onNotify('Assigned teacher to class');
      await refreshEverything();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to assign teacher', true);
    } finally {
      setAssigning(false);
    }
  };

  const handleUnassignTeacher = async (teacherId: number, classId: number) => {
    try {
      await apiRequest('/api/admin/teacher-classes', {
        method: 'DELETE',
        body: JSON.stringify({ teacher_id: teacherId, class_id: classId }),
      });
      onNotify('Removed class assignment');
      await refreshEverything();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove assignment', true);
    }
  };

  const handleUpdateUserRole = async (userId: number, nextRole: UserRole) => {
    try {
      await apiRequest(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      onNotify('User role updated');
      await refreshEverything();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update user role', true);
    }
  };

  const handleReviewLeave = async (id: number, status: 'Approved' | 'Declined') => {
    try {
      await apiRequest(`/api/leave-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          teacher_note: status === 'Approved' ? 'Approved by administration.' : 'Please contact school office.',
        }),
      });
      onNotify(`Leave request ${status.toLowerCase()}`);
      await refreshEverything();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update leave request', true);
    }
  };

  const handleDeleteAnnouncement = async (id: number) => {
    try {
      await apiRequest(`/api/announcements/${id}`, { method: 'DELETE' });
      onNotify('Announcement deleted');
      await refreshEverything();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete announcement', true);
    }
  };

  if (loading && !data) {
    return (
      <div className="stack" aria-busy="true" aria-label="Loading admin dashboard">
        <div className="kpi-strip">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="surface kpi-card">
              <div className="skeleton" style={{ height: 12, width: '50%' }} />
              <div className="skeleton" style={{ height: 28, width: '65%', marginTop: 8 }} />
            </div>
          ))}
        </div>
        <div className="surface surface-body">
          <div className="skeleton" style={{ height: 180, width: '100%' }} />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { metrics, classBreakdown, faculty, users } = data;
  const pendingLeaves = leaveRequests.filter((l) => l.status === 'Pending');

  return (
    <div className="stack">
      <div className="kpi-strip">
        <div className="surface kpi-card">
          <span className="kpi-label">Total Students</span>
          <div className="kpi-value num">{metrics.totalStudents}</div>
          <span className="kpi-sub">Across {metrics.totalClasses} classes</span>
        </div>

        <div className="surface kpi-card">
          <span className="kpi-label">Faculty and Parents</span>
          <div className="kpi-value num">
            {metrics.totalTeachers} / {metrics.totalParents}
          </div>
          <span className="kpi-sub">Teachers and parent accounts</span>
        </div>

        <div className="surface kpi-card">
          <span className="kpi-label">School Attendance</span>
          <div className="kpi-value num">{metrics.schoolAttendanceRate}%</div>
          <span className="kpi-sub">{metrics.pendingLeaveRequests} pending leave requests</span>
        </div>

        <div className="surface kpi-card">
          <span className="kpi-label">School Academic Avg</span>
          <div className="kpi-value num">
            {metrics.schoolAverageScore !== null ? `${metrics.schoolAverageScore}%` : 'No data'}
          </div>
          <span className="kpi-sub">{metrics.bookedConferences} booked conferences</span>
        </div>
      </div>

      <section className="surface">
        <div className="surface-header">
          <div>
            <h2 style={{ fontSize: '1.05rem' }}>Classes and Academic Performance</h2>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 2 }}>
              Create classes, assign homeroom teachers, or inspect any class register.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('directory')}>
              Enroll students
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCreateClass((v) => !v)}>
              <PlusIcon /> {showCreateClass ? 'Close form' : 'Create class'}
            </button>
          </div>
        </div>

        {showCreateClass && (
          <form onSubmit={handleCreateClass} className="surface-body" style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-page)' }}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="adm-cls-name">Class name</label>
                <input
                  id="adm-cls-name"
                  className="input"
                  required
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="Grade 6B"
                />
              </div>
              <div className="field">
                <label htmlFor="adm-cls-room">Classroom</label>
                <input
                  id="adm-cls-room"
                  className="input"
                  required
                  value={classRoom}
                  onChange={(e) => setClassRoom(e.target.value)}
                  placeholder="North Wing, Room 105"
                />
              </div>
              <div className="field">
                <label htmlFor="adm-cls-hr">Homeroom teacher (optional)</label>
                <select
                  id="adm-cls-hr"
                  className="select"
                  value={homeroomId}
                  onChange={(e) => setHomeroomId(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {faculty.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={() => setShowCreateClass(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingClass}>
                {savingClass ? 'Creating...' : 'Create class'}
              </button>
            </div>
          </form>
        )}

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Room</th>
                <th>Homeroom Teacher</th>
                <th>Students</th>
                <th>Avg Score</th>
                <th>Attendance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {classBreakdown.map((cls) => (
                <tr key={cls.id}>
                  <td><strong>{cls.name}</strong></td>
                  <td style={{ color: 'var(--text-secondary)' }}>{cls.room}</td>
                  <td>
                    <select
                      aria-label={`Homeroom teacher for ${cls.name}`}
                      className="select"
                      style={{ minWidth: 165, padding: '5px 8px' }}
                      value={cls.homeroom_teacher_id || ''}
                      onChange={(e) => handleChangeHomeroom(cls.id, e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {faculty.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="num">{cls.student_count}</td>
                  <td className="num">{cls.avg_score !== null ? `${cls.avg_score}%` : 'N/A'}</td>
                  <td className="num">{cls.attendance_rate}%</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          onSelectClass(cls.id);
                          onNavigate('grades');
                        }}
                      >
                        Grades
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          onSelectClass(cls.id);
                          onNavigate('attendance');
                        }}
                      >
                        Attendance
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="asymmetric-grid">
        <div className="stack">
          <section className="surface">
            <div className="surface-header">
              <h2 style={{ fontSize: '1.05rem' }}>Faculty and Class Assignments</h2>
            </div>
            <form
              onSubmit={handleAssignTeacher}
              className="surface-body"
              style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-page)' }}
            >
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="assign-teacher">Teacher</label>
                  <select
                    id="assign-teacher"
                    className="select"
                    value={assignTeacherId}
                    onChange={(e) => setAssignTeacherId(e.target.value)}
                  >
                    {faculty.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="assign-class">Class</label>
                  <select
                    id="assign-class"
                    className="select"
                    value={assignClassId}
                    onChange={(e) => setAssignClassId(e.target.value)}
                  >
                    {classBreakdown.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label htmlFor="assign-subj">Subject taught</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      id="assign-subj"
                      className="input"
                      value={assignSubject}
                      onChange={(e) => setAssignSubject(e.target.value)}
                      placeholder="Mathematics"
                    />
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={assigning || faculty.length === 0 || classBreakdown.length === 0}
                    >
                      Assign
                    </button>
                  </div>
                </div>
              </div>
            </form>

            <div className="surface-body stack" style={{ gap: 14 }}>
              {faculty.map((t) => (
                <div key={t.id} style={{ paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                    <strong>{t.name}</strong>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t.email}</span>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                    {t.subject_specialty || 'Faculty'}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                    {t.assigned_classes.map((ac) => (
                      <span
                        key={ac.class_id}
                        className="tag tag-neutral"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <span>
                          {ac.class_name}: {ac.subject}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${t.name} from ${ac.class_name}`}
                          onClick={() => handleUnassignTeacher(t.id, ac.class_id)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: 'inherit',
                            cursor: 'pointer',
                            padding: 0,
                            display: 'inline-flex',
                          }}
                        >
                          <CloseIcon size={12} />
                        </button>
                      </span>
                    ))}
                    {t.assigned_classes.length === 0 && (
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No classes assigned.</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="surface">
            <div className="surface-header">
              <h2 style={{ fontSize: '1.05rem' }}>User Accounts and Roles</h2>
              <span className="tag tag-neutral num">{users.length} users</span>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.name}</strong>
                        {u.subject_specialty && (
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{u.subject_specialty}</div>
                        )}
                      </td>
                      <td style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{u.email}</td>
                      <td>
                        <select
                          aria-label={`Role for ${u.name}`}
                          className="select"
                          style={{ width: 'auto', padding: '4px 8px' }}
                          disabled={u.id === currentUser.id}
                          value={u.role}
                          onChange={(e) => handleUpdateUserRole(u.id, e.target.value as UserRole)}
                        >
                          <option value="parent">Parent</option>
                          <option value="teacher">Teacher</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="surface">
            <div className="surface-header">
              <h2 style={{ fontSize: '1.05rem' }}>Pending Leave Requests</h2>
              <span className="tag tag-warn num">{pendingLeaves.length} pending</span>
            </div>
            <div className="surface-body stack" style={{ gap: 14 }}>
              {pendingLeaves.map((lr) => (
                <div key={lr.id} style={{ paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong>
                      {lr.student_name} ({lr.class_name})
                    </strong>
                    <span className="tag tag-warn">{lr.status}</span>
                  </div>
                  <div className="num" style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    {lr.date_from} to {lr.date_to} · Parent: {lr.parent_name}
                  </div>
                  <p style={{ marginTop: 6, fontSize: '0.86rem', color: 'var(--text-secondary)' }}>{lr.reason}</p>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleReviewLeave(lr.id, 'Approved')}
                    >
                      <CheckIcon /> Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleReviewLeave(lr.id, 'Declined')}
                    >
                      <CloseIcon /> Decline
                    </button>
                  </div>
                </div>
              ))}
              {pendingLeaves.length === 0 && (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No pending leave requests.</div>
              )}
            </div>
          </section>

          <section className="surface">
            <div className="surface-header">
              <h2 style={{ fontSize: '1.05rem' }}>School Announcements</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('directory')}>
                New notice
              </button>
            </div>
            <div className="surface-body stack" style={{ gap: 14 }}>
              {announcements.map((ann) => (
                <article key={ann.id} style={{ paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span
                      className={
                        ann.priority === 'Urgent'
                          ? 'tag tag-bad'
                          : ann.priority === 'Important'
                            ? 'tag tag-warn'
                            : 'tag tag-neutral'
                      }
                    >
                      {ann.priority}
                    </span>
                    <span className="num" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {ann.class_name || 'All School'} · {ann.created_at.slice(0, 10)}
                    </span>
                  </div>
                  <h3 style={{ fontSize: '0.95rem', marginBottom: 4 }}>{ann.title}</h3>
                  <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>{ann.body}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      Posted by {ann.author_name}
                    </span>
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-sm"
                      aria-label={`Delete ${ann.title}`}
                      onClick={() => handleDeleteAnnouncement(ann.id)}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </article>
              ))}
              {announcements.length === 0 && (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No announcements posted.</div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
