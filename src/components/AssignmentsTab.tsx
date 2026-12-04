import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { Assignment, SchoolClass, Student, User } from '../types';
import { CheckIcon, PlusIcon, TrashIcon } from './Icons';

interface AssignmentsTabProps {
  user: User;
  student: Student;
  classes: SchoolClass[];
  assignments: Assignment[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const AssignmentsTab: React.FC<AssignmentsTabProps> = ({
  user,
  student,
  classes,
  assignments,
  onRefresh,
  onNotify,
}) => {
  const isStaff = user.role === 'teacher' || user.role === 'admin';
  const [showCreate, setShowCreate] = useState(false);
  const [classId, setClassId] = useState<number>(student.class_id);
  const [subject, setSubject] = useState(user.subject_specialty?.split('&')[0]?.trim() || 'Mathematics');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-12');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setClassId(student.class_id);
  }, [student.class_id]);

  const toggleSubmission = async (asg: Assignment) => {
    const nextStatus = asg.submission_status === 'Completed' ? 'Pending' : 'Completed';
    try {
      await apiRequest(`/api/assignments/${asg.id}/submission`, {
        method: 'PATCH',
        body: JSON.stringify({ student_id: student.id, status: nextStatus }),
      });
      onNotify(`Marked "${asg.title}" as ${nextStatus}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update homework status', true);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/assignments', {
        method: 'POST',
        body: JSON.stringify({
          class_id: classId,
          subject,
          title,
          description,
          due_date: dueDate,
        }),
      });
      setTitle('');
      setDescription('');
      setShowCreate(false);
      onNotify('Homework assignment posted to class');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create assignment', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (assignmentId: number) => {
    try {
      await apiRequest(`/api/assignments/${assignmentId}`, { method: 'DELETE' });
      onNotify('Homework assignment removed');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete assignment', true);
    }
  };

  return (
    <div className="stack">
      <div className="surface">
        <div className="surface-header">
          <h2 style={{ fontSize: '1.05rem' }}>Homework for {student.class_name}</h2>
          {isStaff && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCreate((v) => !v)}>
              <PlusIcon /> {showCreate ? 'Close form' : 'Post assignment'}
            </button>
          )}
        </div>

        {showCreate && isStaff && (
          <form onSubmit={handleCreate} className="surface-body" style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-page)' }}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="asg-class">Target class</label>
                <select id="asg-class" className="select" value={classId} onChange={(e) => setClassId(Number(e.target.value))}>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="asg-subject">Subject</label>
                <input id="asg-subject" className="input" required value={subject} onChange={(e) => setSubject(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="asg-title">Assignment title</label>
                <input
                  id="asg-title"
                  className="input"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Lab Worksheet 5"
                />
              </div>
              <div className="field">
                <label htmlFor="asg-due">Due date</label>
                <input id="asg-due" type="date" className="input" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </div>
            </div>
            <div className="field" style={{ marginTop: 12 }}>
              <label htmlFor="asg-desc">Instructions</label>
              <textarea
                id="asg-desc"
                className="textarea"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Page numbers, materials, or submission notes"
              />
            </div>
            <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn btn-sm" onClick={() => setShowCreate(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? 'Posting...' : 'Post homework'}
              </button>
            </div>
          </form>
        )}

        <div className="surface-body stack" style={{ gap: 12 }}>
          {assignments.map((asg) => {
            const done = asg.submission_status === 'Completed';
            return (
              <div
                key={asg.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 16,
                  padding: 16,
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  background: done ? 'var(--status-ok-bg)' : 'var(--bg-page)',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: '1 1 260px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="tag tag-accent">{asg.subject}</span>
                    <strong style={{ fontSize: '0.96rem', textDecoration: done ? 'line-through' : 'none' }}>{asg.title}</strong>
                  </div>
                  <p style={{ marginTop: 8, marginBottom: 8, color: 'var(--text-secondary)', fontSize: '0.88rem' }}>{asg.description}</p>
                  <div className="num" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Assigned by {asg.teacher_name}, due {asg.due_date}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${done ? 'btn-primary' : ''}`}
                    onClick={() => toggleSubmission(asg)}
                  >
                    {done && <CheckIcon />}
                    <span>{done ? 'Completed' : 'Mark complete'}</span>
                  </button>
                  {isStaff && (
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-sm"
                      aria-label={`Delete ${asg.title}`}
                      onClick={() => handleDelete(asg.id)}
                    >
                      <TrashIcon />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {assignments.length === 0 && (
            <div style={{ color: 'var(--text-muted)', padding: 12 }}>
              No homework assignments posted for {student.class_name} yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
