import React from 'react';
import { apiRequest } from '../api';
import { Announcement, ConferenceSlot, Student, StudentSummary, User } from '../types';
import { TrashIcon } from './Icons';

interface OverviewTabProps {
  user: User;
  student: Student | null;
  summary: StudentSummary | null;
  loadingSummary: boolean;
  announcements: Announcement[];
  conferences: ConferenceSlot[];
  onNavigate: (tab: 'grades' | 'attendance' | 'assignments' | 'messages' | 'conferences') => void;
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  user,
  student,
  summary,
  loadingSummary,
  announcements,
  conferences,
  onNavigate,
  onRefresh,
  onNotify,
}) => {
  const bookedConferences = conferences.filter((c) => c.status === 'Booked');

  const handleDeleteAnnouncement = async (id: number) => {
    try {
      await apiRequest(`/api/announcements/${id}`, { method: 'DELETE' });
      onNotify('Announcement deleted');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete announcement', true);
    }
  };

  const priorityTag = (p: Announcement['priority']) => {
    if (p === 'Urgent') return 'tag tag-bad';
    if (p === 'Important') return 'tag tag-warn';
    return 'tag tag-neutral';
  };

  if (loadingSummary && !summary) {
    return (
      <div className="stack" aria-busy="true" aria-label="Loading student summary">
        <div className="kpi-strip">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="surface kpi-card">
              <div className="skeleton" style={{ height: 12, width: '50%' }} />
              <div className="skeleton" style={{ height: 28, width: '65%', marginTop: 8 }} />
              <div className="skeleton" style={{ height: 12, width: '80%', marginTop: 6 }} />
            </div>
          ))}
        </div>
        <div className="asymmetric-grid">
          <div className="surface surface-body">
            <div className="skeleton" style={{ height: 20, width: '40%', marginBottom: 16 }} />
            <div className="skeleton" style={{ height: 140, width: '100%' }} />
          </div>
          <div className="surface surface-body">
            <div className="skeleton" style={{ height: 20, width: '55%', marginBottom: 16 }} />
            <div className="skeleton" style={{ height: 140, width: '100%' }} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="kpi-strip">
        <div className="surface kpi-card">
          <span className="kpi-label">Academic Average</span>
          <div className="kpi-value num">
            {summary?.stats.avgScore !== null && summary?.stats.avgScore !== undefined
              ? `${summary.stats.avgScore}%`
              : 'No data'}
          </div>
          <span className="kpi-sub">
            Grade: <strong>{summary?.stats.avgLetter || 'None'}</strong> ({summary?.grades.length ?? 0} graded)
          </span>
        </div>

        <div className="surface kpi-card">
          <span className="kpi-label">Attendance Rate</span>
          <div className="kpi-value num">{summary ? `${summary.stats.attendanceRate}%` : 'No data'}</div>
          <span className="kpi-sub">
            {summary ? `${summary.stats.presentDays} of ${summary.stats.totalDays} school days` : 'Select a student'}
          </span>
        </div>

        <div className="surface kpi-card">
          <span className="kpi-label">Pending Homework</span>
          <div className="kpi-value num">{summary ? summary.stats.pendingAssignments : 0}</div>
          <span className="kpi-sub">
            {summary?.assignments.length ?? 0} total tasks in {student?.class_name || 'class'}
          </span>
        </div>

        <div className="surface kpi-card">
          <span className="kpi-label">Upcoming Conferences</span>
          <div className="kpi-value num">{bookedConferences.length}</div>
          <span className="kpi-sub">
            {conferences.filter((c) => c.status === 'Available').length} open time slots
          </span>
        </div>
      </div>

      <div className="asymmetric-grid">
        <div className="stack">
          <div className="surface">
            <div className="surface-header">
              <h2 style={{ fontSize: '1.05rem' }}>Recent Grades and Remarks</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('grades')}>
                View all grades
              </button>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Assessment</th>
                    <th>Score</th>
                    <th>Teacher Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {(summary?.grades || []).slice(0, 4).map((g) => (
                    <tr key={g.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{g.subject}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{g.teacher_name}</div>
                      </td>
                      <td>
                        <div>{g.assessment_title}</div>
                        <div className="num" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {g.graded_at}
                        </div>
                      </td>
                      <td className="num" style={{ whiteSpace: 'nowrap' }}>
                        <strong>
                          {g.score}/{g.max_score}
                        </strong>{' '}
                        <span className="tag tag-ok" style={{ marginLeft: 4 }}>
                          {g.letter_grade}
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                        {g.remark || 'No remark recorded.'}
                      </td>
                    </tr>
                  ))}
                  {(!summary || summary.grades.length === 0) && (
                    <tr>
                      <td colSpan={4} style={{ color: 'var(--text-muted)', padding: 20 }}>
                        No grades posted for this student yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="surface">
            <div className="surface-header">
              <h2 style={{ fontSize: '1.05rem' }}>Homework and Upcoming Deadlines</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('assignments')}>
                View homework
              </button>
            </div>
            <div className="surface-body stack" style={{ gap: 14 }}>
              {(summary?.assignments || []).slice(0, 3).map((a) => (
                <div
                  key={a.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 12,
                    paddingBottom: 14,
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="tag tag-accent">{a.subject}</span>
                      <strong style={{ fontSize: '0.95rem' }}>{a.title}</strong>
                    </div>
                    <p style={{ marginTop: 6, fontSize: '0.86rem', color: 'var(--text-secondary)' }}>{a.description}</p>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <span className={a.submission_status === 'Completed' ? 'tag tag-ok' : 'tag tag-warn'}>
                      {a.submission_status}
                    </span>
                    <div className="num" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      Due {a.due_date}
                    </div>
                  </div>
                </div>
              ))}
              {(!summary || summary.assignments.length === 0) && (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No assignments scheduled.</div>
              )}
            </div>
          </div>
        </div>

        <div className="stack">
          {student && (
            <div className="surface">
              <div className="surface-header">
                <h2 style={{ fontSize: '1.05rem' }}>Student Profile</h2>
                <span className="tag tag-neutral">{student.class_name}</span>
              </div>
              <div className="surface-body">
                <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>{student.name}</div>
                <div className="num" style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Roll {student.roll_number} · House {student.house}
                </div>
                <div
                  style={{
                    marginTop: 14,
                    paddingTop: 12,
                    borderTop: '1px solid var(--border)',
                    fontSize: '0.875rem',
                    color: 'var(--text-secondary)',
                    display: 'grid',
                    gap: 6,
                  }}
                >
                  <div>Room: {student.class_room}</div>
                  <div>Homeroom teacher: {student.homeroom_teacher_name || 'Assigned faculty'}</div>
                  {user.role !== 'parent' && (
                    <div>
                      Parent: {student.parent_name} ({student.parent_email})
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('messages')}>
                    Message {user.role === 'parent' ? 'Teacher' : 'Parent'}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => onNavigate('conferences')}>
                    Schedule Conference
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="surface">
            <div className="surface-header">
              <h2 style={{ fontSize: '1.05rem' }}>School Announcements</h2>
            </div>
            <div className="surface-body stack" style={{ gap: 14 }}>
              {announcements.map((ann) => (
                <article key={ann.id} style={{ paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span className={priorityTag(ann.priority)}>{ann.priority}</span>
                    <span className="num" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {ann.class_name || 'All School'} · {ann.created_at.slice(0, 10)}
                    </span>
                  </div>
                  <h3 style={{ fontSize: '0.95rem', marginBottom: 4 }}>{ann.title}</h3>
                  <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>{ann.body}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, gap: 8 }}>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      Posted by {ann.author_name}
                    </span>
                    {(user.role === 'admin' || (user.role === 'teacher' && ann.author_id === user.id)) && (
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        aria-label={`Delete ${ann.title}`}
                        onClick={() => handleDeleteAnnouncement(ann.id)}
                      >
                        <TrashIcon />
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {announcements.length === 0 && (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No recent announcements.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
