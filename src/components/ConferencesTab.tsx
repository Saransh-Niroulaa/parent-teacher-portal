import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { ConferenceSlot, Student, User } from '../types';
import { CheckIcon, CloseIcon, PlusIcon, TrashIcon } from './Icons';

interface ConferencesTabProps {
  user: User;
  students: Student[];
  activeStudent: Student | null;
  teachers: User[];
  slots: ConferenceSlot[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const ConferencesTab: React.FC<ConferencesTabProps> = ({
  user,
  students,
  activeStudent,
  teachers,
  slots,
  onRefresh,
  onNotify,
}) => {
  const isStaff = user.role === 'teacher' || user.role === 'admin';

  const [bookingSlotId, setBookingSlotId] = useState<number | null>(null);
  const [bookStudentId, setBookStudentId] = useState<number>(activeStudent?.id || students[0]?.id || 0);
  const [topic, setTopic] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [slotDate, setSlotDate] = useState('2026-12-15');
  const [startTime, setStartTime] = useState('15:30');
  const [endTime, setEndTime] = useState('15:50');
  const [mode, setMode] = useState<'In-Person' | 'Video Call'>('In-Person');
  const [locationOrLink, setLocationOrLink] = useState('East Hall, Room 204');
  const [teacherId, setTeacherId] = useState<number>(teachers[0]?.id || user.id);
  const [completingSlotId, setCompletingSlotId] = useState<number | null>(null);
  const [meetingNotes, setMeetingNotes] = useState('');

  useEffect(() => {
    if (activeStudent) {
      setBookStudentId(activeStudent.id);
    } else if (students.length > 0) {
      setBookStudentId(students[0].id);
    } else {
      setBookStudentId(0);
    }
  }, [activeStudent, students]);

  useEffect(() => {
    if (teachers.length > 0 && !teachers.some((t) => t.id === teacherId)) {
      setTeacherId(teachers[0].id);
    }
  }, [teachers, teacherId]);

  const bookedOrPast = slots.filter((s) => s.status !== 'Available');
  const available = slots.filter((s) => s.status === 'Available');

  const handleBook = async (e: React.FormEvent, slotId: number) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest(`/api/conferences/${slotId}/book`, {
        method: 'POST',
        body: JSON.stringify({
          student_id: bookStudentId || activeStudent?.id,
          topic,
        }),
      });
      setBookingSlotId(null);
      setTopic('');
      onNotify('Parent-teacher conference confirmed');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to book conference slot', true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (slotId: number, action: 'cancel' | 'complete', notes?: string) => {
    try {
      await apiRequest(`/api/conferences/${slotId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          action,
          meeting_notes:
            action === 'complete'
              ? (notes || '').trim() || 'Discussed term progress and learning goals.'
              : null,
        }),
      });
      setCompletingSlotId(null);
      setMeetingNotes('');
      onNotify(action === 'complete' ? 'Conference marked completed' : 'Conference booking cancelled');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update conference status', true);
    }
  };

  const handleDeleteSlot = async (slotId: number) => {
    try {
      await apiRequest(`/api/conferences/${slotId}`, { method: 'DELETE' });
      onNotify('Conference slot removed');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove slot', true);
    }
  };

  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (endTime <= startTime) {
      onNotify('End time must be later than start time', true);
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/conferences', {
        method: 'POST',
        body: JSON.stringify({
          date: slotDate,
          start_time: startTime,
          end_time: endTime,
          mode,
          location_or_link: locationOrLink,
          teacher_id: user.role === 'admin' ? teacherId : user.id,
        }),
      });
      setShowCreate(false);
      onNotify('New conference slot published');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create slot', true);
    } finally {
      setSubmitting(false);
    }
  };

  const statusTag = (status: ConferenceSlot['status']) => {
    if (status === 'Booked') return 'tag tag-ok';
    if (status === 'Completed') return 'tag tag-accent';
    if (status === 'Cancelled') return 'tag tag-bad';
    return 'tag tag-warn';
  };

  return (
    <div className="two-col-grid">
      <div className="surface">
        <div className="surface-header">
          <h2 style={{ fontSize: '1.05rem' }}>Scheduled Conferences</h2>
          {isStaff && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCreate((v) => !v)}>
              <PlusIcon /> {showCreate ? 'Close' : 'Open new slot'}
            </button>
          )}
        </div>

        {showCreate && isStaff && (
          <form onSubmit={handleCreateSlot} className="surface-body" style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-page)' }}>
            <div className="form-grid">
              {user.role === 'admin' && (
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label htmlFor="conf-teacher">Teacher</label>
                  <select id="conf-teacher" className="select" value={teacherId} onChange={(e) => setTeacherId(Number(e.target.value))}>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.subject_specialty})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="field">
                <label htmlFor="conf-date">Date</label>
                <input id="conf-date" type="date" className="input" required value={slotDate} onChange={(e) => setSlotDate(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="conf-mode">Format</label>
                <select
                  id="conf-mode"
                  className="select"
                  value={mode}
                  onChange={(e) => {
                    const next = e.target.value as 'In-Person' | 'Video Call';
                    setMode(next);
                    setLocationOrLink(next === 'Video Call' ? 'https://meet.atrium.edu/faculty-room' : 'East Hall, Room 204');
                  }}
                >
                  <option value="In-Person">In-Person</option>
                  <option value="Video Call">Video Call</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="conf-start">Start time</label>
                <input id="conf-start" type="time" className="input" required value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="conf-end">End time</label>
                <input id="conf-end" type="time" className="input" required value={endTime} onChange={(e) => setEndTime(e.target.value)} />
              </div>
            </div>
            <div className="field" style={{ marginTop: 12 }}>
              <label htmlFor="conf-loc">{mode === 'Video Call' ? 'Meeting link' : 'Classroom or office'}</label>
              <input id="conf-loc" className="input" required value={locationOrLink} onChange={(e) => setLocationOrLink(e.target.value)} />
            </div>
            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                Publish slot
              </button>
            </div>
          </form>
        )}

        <div className="surface-body stack" style={{ gap: 14 }}>
          {bookedOrPast.map((slot) => (
            <div key={slot.id} style={{ padding: 15, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', background: 'var(--bg-page)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong>{slot.teacher_name}</strong>
                <span className={statusTag(slot.status)}>{slot.status}</span>
              </div>
              <div className="num" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                {slot.date}, {slot.start_time} to {slot.end_time}
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 4 }}>
                {slot.mode}: {slot.location_or_link}
              </div>
              {slot.student_name && (
                <div style={{ marginTop: 8, fontSize: '0.86rem' }}>
                  <strong>Student:</strong> {slot.student_name} {slot.parent_name ? `(${slot.parent_name})` : ''}
                </div>
              )}
              {slot.topic && (
                <div style={{ marginTop: 4, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  <strong>Agenda:</strong> {slot.topic}
                </div>
              )}
              {slot.meeting_notes && (
                <div style={{ marginTop: 6, fontSize: '0.84rem', color: 'var(--status-ok)' }}>
                  <strong>Notes:</strong> {slot.meeting_notes}
                </div>
              )}
              {slot.status === 'Booked' && (
                completingSlotId === slot.id && isStaff ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleStatusChange(slot.id, 'complete', meetingNotes);
                    }}
                    className="stack"
                    style={{ gap: 8, marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}
                  >
                    <div className="field">
                      <label htmlFor={`notes-${slot.id}`}>Meeting notes</label>
                      <textarea
                        id={`notes-${slot.id}`}
                        className="textarea"
                        value={meetingNotes}
                        onChange={(e) => setMeetingNotes(e.target.value)}
                        placeholder="Key takeaways and next steps"
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="submit" className="btn btn-primary btn-sm">
                        Save and complete
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          setCompletingSlotId(null);
                          setMeetingNotes('');
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                    {isStaff && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setCompletingSlotId(slot.id);
                          setMeetingNotes('');
                        }}
                      >
                        <CheckIcon /> Complete
                      </button>
                    )}
                    <button type="button" className="btn btn-sm" onClick={() => handleStatusChange(slot.id, 'cancel')}>
                      <CloseIcon /> Cancel booking
                    </button>
                  </div>
                )
              )}
            </div>
          ))}
          {bookedOrPast.length === 0 && (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No booked conferences yet.</div>
          )}
        </div>
      </div>

      <div className="surface">
        <div className="surface-header">
          <h2 style={{ fontSize: '1.05rem' }}>Available Faculty Slots</h2>
          <span className="tag tag-neutral num">{available.length} open</span>
        </div>
        <div className="surface-body stack" style={{ gap: 14 }}>
          {available.map((slot) => (
            <div key={slot.id} style={{ padding: 15, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <strong style={{ fontSize: '0.96rem' }}>{slot.teacher_name}</strong>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{slot.teacher_specialty}</div>
                </div>
                <span className="tag tag-neutral">{slot.mode}</span>
              </div>
              <div className="num" style={{ fontSize: '0.84rem', marginTop: 8 }}>
                {slot.date}, {slot.start_time} to {slot.end_time}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 3 }}>{slot.location_or_link}</div>

              {isStaff && (user.role === 'admin' || slot.teacher_id === user.id) && (
                <div style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    onClick={() => handleDeleteSlot(slot.id)}
                  >
                    <TrashIcon /> Remove open slot
                  </button>
                </div>
              )}

              {user.role === 'parent' && students.length === 0 && (
                <div style={{ marginTop: 10, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Link a child from Overview to book a conference slot.
                </div>
              )}

              {user.role === 'parent' && students.length > 0 && (
                bookingSlotId === slot.id ? (
                  <form onSubmit={(e) => handleBook(e, slot.id)} className="stack" style={{ gap: 10, marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                    <div className="field">
                      <label htmlFor={`book-child-${slot.id}`}>Select child</label>
                      <select
                        id={`book-child-${slot.id}`}
                        className="select"
                        value={bookStudentId || activeStudent?.id || ''}
                        onChange={(e) => setBookStudentId(Number(e.target.value))}
                      >
                        {students.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name} ({st.class_name})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor={`book-topic-${slot.id}`}>Discussion topic</label>
                      <input
                        id={`book-topic-${slot.id}`}
                        className="input"
                        required
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder="Midterm reading goals"
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                        Confirm booking
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => setBookingSlotId(null)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setBookingSlotId(slot.id);
                        setBookStudentId(activeStudent?.id || students[0]?.id || 0);
                      }}
                    >
                      Book this slot
                    </button>
                  </div>
                )
              )}
            </div>
          ))}
          {available.length === 0 && (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>All current faculty slots are booked.</div>
          )}
        </div>
      </div>
    </div>
  );
};
