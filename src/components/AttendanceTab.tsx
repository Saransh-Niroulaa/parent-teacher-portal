import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { AttendanceRecord, LeaveRequest, SchoolClass, Student, User } from '../types';
import { CheckIcon, CloseIcon } from './Icons';

interface AttendanceTabProps {
  user: User;
  classes: SchoolClass[];
  student: Student;
  allStudents: Student[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const AttendanceTab: React.FC<AttendanceTabProps> = ({
  user,
  classes,
  student,
  allStudents,
  attendance,
  leaveRequests,
  onRefresh,
  onNotify,
}) => {
  const isStaff = user.role === 'teacher' || user.role === 'admin';

  const [dateFrom, setDateFrom] = useState('2026-12-14');
  const [dateTo, setDateTo] = useState('2026-12-14');
  const [reason, setReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);

  const [rollDate, setRollDate] = useState('2026-12-04');
  const [rollClassId, setRollClassId] = useState<number>(student.class_id);
  const [rollMap, setRollMap] = useState<Record<number, { status: AttendanceRecord['status']; note: string }>>({});
  const [savingRoll, setSavingRoll] = useState(false);
  const [staffLeaves, setStaffLeaves] = useState<LeaveRequest[]>(leaveRequests);
  const [loadingLeaves, setLoadingLeaves] = useState(false);
  const [leaveNotes, setLeaveNotes] = useState<Record<number, string>>({});

  useEffect(() => {
    setRollClassId(student.class_id);
  }, [student.class_id]);

  useEffect(() => {
    const classStudents = allStudents.filter((s) => s.class_id === rollClassId);
    const buildDefaults = () => {
      const next: Record<number, { status: AttendanceRecord['status']; note: string }> = {};
      for (const s of classStudents) {
        next[s.id] = { status: 'Present', note: '' };
      }
      return next;
    };

    if (!isStaff || !rollClassId || !rollDate) {
      setRollMap(buildDefaults());
      return;
    }

    let cancelled = false;
    apiRequest<{ records: AttendanceRecord[] }>(`/api/attendance?class_id=${rollClassId}&date=${encodeURIComponent(rollDate)}`)
      .then((res) => {
        if (cancelled) return;
        const next = buildDefaults();
        for (const rec of res.records) {
          next[rec.student_id] = { status: rec.status, note: rec.note || '' };
        }
        setRollMap(next);
      })
      .catch(() => {
        if (!cancelled) setRollMap(buildDefaults());
      });

    return () => {
      cancelled = true;
    };
  }, [isStaff, rollClassId, rollDate, allStudents]);

  useEffect(() => {
    if (isStaff) {
      setLoadingLeaves(true);
      apiRequest<{ leaveRequests: LeaveRequest[] }>('/api/leave-requests')
        .then((res) => setStaffLeaves(res.leaveRequests))
        .catch(() => setStaffLeaves(leaveRequests))
        .finally(() => setLoadingLeaves(false));
    } else {
      setStaffLeaves(leaveRequests);
    }
  }, [isStaff, leaveRequests]);

  const statusTag = (status: AttendanceRecord['status']) => {
    if (status === 'Present') return 'tag tag-ok';
    if (status === 'Absent') return 'tag tag-bad';
    if (status === 'Late') return 'tag tag-warn';
    return 'tag tag-accent';
  };

  const leaveTag = (status: LeaveRequest['status']) => {
    if (status === 'Approved') return 'tag tag-ok';
    if (status === 'Declined') return 'tag tag-bad';
    return 'tag tag-warn';
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (dateTo < dateFrom) {
      onNotify('End date cannot be earlier than start date', true);
      return;
    }
    setSubmittingLeave(true);
    try {
      await apiRequest('/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify({
          student_id: student.id,
          date_from: dateFrom,
          date_to: dateTo,
          reason,
        }),
      });
      setReason('');
      onNotify(`Leave notice submitted for ${student.name}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to send leave notice', true);
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleSaveRollCall = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRoll(true);
    try {
      const records = Object.entries(rollMap).map(([sid, val]) => ({
        student_id: Number(sid),
        status: val.status,
        note: val.note,
      }));
      await apiRequest('/api/attendance', {
        method: 'POST',
        body: JSON.stringify({ date: rollDate, records }),
      });
      onNotify(`Attendance saved for ${rollDate}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save attendance', true);
    } finally {
      setSavingRoll(false);
    }
  };

  const handleReviewLeave = async (id: number, status: 'Approved' | 'Declined') => {
    try {
      const customNote = (leaveNotes[id] || '').trim();
      await apiRequest(`/api/leave-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          teacher_note:
            customNote ||
            (status === 'Approved' ? 'Noted and excused in class register.' : 'Please contact homeroom teacher.'),
        }),
      });
      onNotify(`Leave request ${status.toLowerCase()}`);
      const res = await apiRequest<{ leaveRequests: LeaveRequest[] }>('/api/leave-requests');
      setStaffLeaves(res.leaveRequests);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update leave request', true);
    }
  };

  const classRoster = allStudents.filter((s) => s.class_id === rollClassId);
  const classOptions = classes.length > 0
    ? classes
    : Array.from(new Map(allStudents.map((s) => [s.class_id, { id: s.class_id, name: s.class_name }])).values());

  const counts = {
    Present: attendance.filter((a) => a.status === 'Present').length,
    Late: attendance.filter((a) => a.status === 'Late').length,
    Excused: attendance.filter((a) => a.status === 'Excused').length,
    Absent: attendance.filter((a) => a.status === 'Absent').length,
  };

  return (
    <div className="asymmetric-grid">
      <div className="stack">
        {isStaff && (
          <div className="surface">
            <div className="surface-header">
              <h2 style={{ fontSize: '1.05rem' }}>Take Class Roll Call</h2>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  aria-label="Select class"
                  className="select"
                  style={{ width: 'auto', padding: '6px 10px' }}
                  value={rollClassId}
                  onChange={(e) => setRollClassId(Number(e.target.value))}
                >
                  {classOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  aria-label="Roll call date"
                  type="date"
                  className="input"
                  style={{ width: 'auto', padding: '6px 10px' }}
                  value={rollDate}
                  onChange={(e) => setRollDate(e.target.value)}
                />
              </div>
            </div>
            <form onSubmit={handleSaveRollCall}>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Status</th>
                      <th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classRoster.map((st) => {
                      const entry = rollMap[st.id] || { status: 'Present', note: '' };
                      return (
                        <tr key={st.id}>
                          <td>
                            <strong>{st.name}</strong>
                            <div className="num" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {st.roll_number}
                            </div>
                          </td>
                          <td>
                            <select
                              aria-label={`Attendance status for ${st.name}`}
                              className="select"
                              value={entry.status}
                              onChange={(e) =>
                                setRollMap((prev) => ({
                                  ...prev,
                                  [st.id]: { ...entry, status: e.target.value as AttendanceRecord['status'] },
                                }))
                              }
                            >
                              <option value="Present">Present</option>
                              <option value="Late">Late</option>
                              <option value="Excused">Excused</option>
                              <option value="Absent">Absent</option>
                            </select>
                          </td>
                          <td>
                            <input
                              aria-label={`Attendance note for ${st.name}`}
                              className="input"
                              placeholder="Optional note"
                              value={entry.note}
                              onChange={(e) =>
                                setRollMap((prev) => ({
                                  ...prev,
                                  [st.id]: { ...entry, note: e.target.value },
                                }))
                              }
                            />
                          </td>
                        </tr>
                      );
                    })}
                    {classRoster.length === 0 && (
                      <tr>
                        <td colSpan={3} style={{ padding: 20, color: 'var(--text-muted)' }}>
                          No students enrolled in this class yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div style={{ padding: '14px 20px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingRoll || classRoster.length === 0}>
                  {savingRoll ? 'Saving...' : 'Save roll call'}
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="surface">
          <div className="surface-header">
            <h2 style={{ fontSize: '1.05rem' }}>Daily Attendance Log for {student.name}</h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span className="tag tag-ok num">{counts.Present} Present</span>
              <span className="tag tag-warn num">{counts.Late} Late</span>
              <span className="tag tag-accent num">{counts.Excused} Excused</span>
              <span className="tag tag-bad num">{counts.Absent} Absent</span>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Remarks</th>
                  <th>Marked By</th>
                </tr>
              </thead>
              <tbody>
                {attendance.map((rec) => (
                  <tr key={rec.id}>
                    <td className="num">{rec.date}</td>
                    <td>
                      <span className={statusTag(rec.status)}>{rec.status}</span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>{rec.note || 'None'}</td>
                    <td style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>{rec.marked_by_name || 'Faculty'}</td>
                  </tr>
                ))}
                {attendance.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ padding: 20, color: 'var(--text-muted)' }}>
                      No attendance records yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="stack">
        {user.role === 'parent' && (
          <div className="surface">
            <div className="surface-header">
              <h2 style={{ fontSize: '1.05rem' }}>Send Absence or Leave Note</h2>
            </div>
            <form onSubmit={handleLeaveSubmit} className="surface-body stack" style={{ gap: 13 }}>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="leave-from">From date</label>
                  <input
                    id="leave-from"
                    type="date"
                    className="input"
                    required
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="leave-to">To date</label>
                  <input
                    id="leave-to"
                    type="date"
                    className="input"
                    required
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="leave-reason">Reason for absence</label>
                <textarea
                  id="leave-reason"
                  className="textarea"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={`Reason for ${student.name}'s planned absence`}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={submittingLeave}>
                {submittingLeave ? 'Sending...' : 'Send leave note'}
              </button>
            </form>
          </div>
        )}

        <div className="surface">
          <div className="surface-header">
            <h2 style={{ fontSize: '1.05rem' }}>{isStaff ? 'Parent Leave Requests' : 'Leave Notice History'}</h2>
          </div>
          <div className="surface-body stack" style={{ gap: 14 }}>
            {loadingLeaves ? (
              <div className="stack">
                <div className="skeleton" style={{ height: 48, width: '100%' }} />
                <div className="skeleton" style={{ height: 48, width: '100%' }} />
              </div>
            ) : (
              <>
                {(isStaff ? staffLeaves : leaveRequests).map((lr) => (
                  <div key={lr.id} style={{ paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: '0.94rem' }}>
                        {lr.student_name || student.name} {lr.class_name ? `(${lr.class_name})` : ''}
                      </strong>
                      <span className={leaveTag(lr.status)}>{lr.status}</span>
                    </div>
                    <div className="num" style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      {lr.date_from} to {lr.date_to}
                    </div>
                    <p style={{ marginTop: 6, fontSize: '0.86rem', color: 'var(--text-secondary)' }}>{lr.reason}</p>
                    {lr.teacher_note && (
                      <div style={{ marginTop: 6, fontSize: '0.82rem', color: 'var(--status-ok)' }}>
                        Teacher note: {lr.teacher_note}
                      </div>
                    )}
                    {isStaff && lr.status === 'Pending' && (
                      <div className="stack" style={{ gap: 8, marginTop: 10 }}>
                        <input
                          aria-label={`Teacher note for ${lr.student_name || student.name}`}
                          className="input"
                          placeholder="Optional teacher note"
                          value={leaveNotes[lr.id] || ''}
                          onChange={(e) =>
                            setLeaveNotes((prev) => ({ ...prev, [lr.id]: e.target.value }))
                          }
                        />
                        <div style={{ display: 'flex', gap: 8 }}>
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
                    )}
                  </div>
                ))}
                {(isStaff ? staffLeaves : leaveRequests).length === 0 && (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No leave requests on file.</div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
