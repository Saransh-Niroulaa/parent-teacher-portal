import React, { useMemo, useState } from 'react';
import { apiRequest } from '../api';
import { Grade, Student, User } from '../types';
import { PlusIcon, TrashIcon } from './Icons';

interface GradesTabProps {
  user: User;
  student: Student;
  grades: Grade[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const GradesTab: React.FC<GradesTabProps> = ({ user, student, grades, onRefresh, onNotify }) => {
  const canEdit = user.role === 'teacher' || user.role === 'admin';
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [termFilter, setTermFilter] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [editingGradeId, setEditingGradeId] = useState<number | null>(null);

  const [subject, setSubject] = useState(user.subject_specialty?.split('&')[0]?.trim() || 'Mathematics');
  const [title, setTitle] = useState('');
  const [term, setTerm] = useState('Term 2, 2026');
  const [score, setScore] = useState('90');
  const [maxScore, setMaxScore] = useState('100');
  const [remark, setRemark] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const subjects = useMemo(() => {
    const unique = Array.from(new Set(grades.map((g) => g.subject)));
    return ['All', ...unique];
  }, [grades]);

  const terms = useMemo(() => {
    const unique = Array.from(new Set(grades.map((g) => g.term)));
    return ['All', ...unique];
  }, [grades]);

  const termScopedGrades = useMemo(() => {
    if (termFilter === 'All') return grades;
    return grades.filter((g) => g.term === termFilter);
  }, [grades, termFilter]);

  const subjectAverages = useMemo(() => {
    const map = new Map<string, { totalPct: number; count: number }>();
    for (const g of termScopedGrades) {
      const pct = (g.score / g.max_score) * 100;
      const cur = map.get(g.subject) || { totalPct: 0, count: 0 };
      map.set(g.subject, { totalPct: cur.totalPct + pct, count: cur.count + 1 });
    }
    return Array.from(map.entries()).map(([subj, v]) => ({
      subject: subj,
      avg: Math.round((v.totalPct / v.count) * 10) / 10,
      count: v.count,
    }));
  }, [termScopedGrades]);

  const filteredGrades = useMemo(() => {
    if (subjectFilter === 'All') return termScopedGrades;
    return termScopedGrades.filter((g) => g.subject === subjectFilter);
  }, [termScopedGrades, subjectFilter]);

  const startCreate = () => {
    setEditingGradeId(null);
    setSubject(user.subject_specialty?.split('&')[0]?.trim() || 'Mathematics');
    setTitle('');
    setTerm('Term 2, 2026');
    setScore('90');
    setMaxScore('100');
    setRemark('');
    setShowForm((v) => !v);
  };

  const startEdit = (g: Grade) => {
    setEditingGradeId(g.id);
    setSubject(g.subject);
    setTitle(g.assessment_title);
    setTerm(g.term);
    setScore(String(g.score));
    setMaxScore(String(g.max_score));
    setRemark(g.remark || '');
    setShowForm(true);
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingGradeId) {
        await apiRequest(`/api/grades/${editingGradeId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            subject,
            assessment_title: title,
            term,
            score: Number(score),
            max_score: Number(maxScore),
            remark,
          }),
        });
        onNotify(`Grade updated for ${student.name}`);
      } else {
        await apiRequest('/api/grades', {
          method: 'POST',
          body: JSON.stringify({
            student_id: student.id,
            subject,
            assessment_title: title,
            term,
            score: Number(score),
            max_score: Number(maxScore),
            remark,
          }),
        });
        onNotify(`Grade recorded for ${student.name}`);
      }
      setEditingGradeId(null);
      setTitle('');
      setRemark('');
      setShowForm(false);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save grade', true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/grades/${id}`, { method: 'DELETE' });
      onNotify('Grade entry removed');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove grade', true);
    }
  };

  return (
    <div className="stack">
      <div className="surface">
        <div className="surface-header">
          <h2 style={{ fontSize: '1.05rem' }}>Subject Averages for {student.name}</h2>
          {canEdit && (
            <button type="button" className="btn btn-primary btn-sm" onClick={startCreate}>
              <PlusIcon /> {showForm && !editingGradeId ? 'Close form' : 'Record grade'}
            </button>
          )}
        </div>

        {showForm && canEdit && (
          <form onSubmit={handleSaveGrade} className="surface-body" style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-page)' }}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="grade-subject">Subject</label>
                <input id="grade-subject" className="input" required value={subject} onChange={(e) => setSubject(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="grade-title">Assessment title</label>
                <input
                  id="grade-title"
                  className="input"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Unit 4 Algebra Test"
                />
              </div>
              <div className="field">
                <label htmlFor="grade-score">Score</label>
                <input id="grade-score" type="number" step="0.5" min="0" className="input" required value={score} onChange={(e) => setScore(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="grade-max">Maximum score</label>
                <input id="grade-max" type="number" step="1" min="1" className="input" required value={maxScore} onChange={(e) => setMaxScore(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="grade-term">Term</label>
                <input id="grade-term" className="input" required value={term} onChange={(e) => setTerm(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="grade-remark">Teacher remark</label>
                <input
                  id="grade-remark"
                  className="input"
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="Feedback for parent and student"
                />
              </div>
            </div>
            <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setShowForm(false);
                  setEditingGradeId(null);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                {submitting ? 'Saving...' : editingGradeId ? 'Update grade' : 'Save grade'}
              </button>
            </div>
          </form>
        )}

        <div className="surface-body">
          {subjectAverages.length > 0 ? (
            <div className="two-col-grid" style={{ gap: 16 }}>
              {subjectAverages.map((sa) => (
                <div key={sa.subject} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                    <strong>{sa.subject}</strong>
                    <span className="num">
                      {sa.avg}% <span style={{ color: 'var(--text-muted)' }}>({sa.count})</span>
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${Math.min(100, sa.avg)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ color: 'var(--text-muted)' }}>No subject scores recorded yet.</div>
          )}
        </div>
      </div>

      <div className="surface">
        <div className="surface-header">
          <h2 style={{ fontSize: '1.05rem' }}>All Assessments</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {terms.length > 2 && (
              <select
                aria-label="Filter by term"
                className="select"
                style={{ width: 'auto', padding: '5px 10px' }}
                value={termFilter}
                onChange={(e) => setTermFilter(e.target.value)}
              >
                {terms.map((t) => (
                  <option key={t} value={t}>
                    {t === 'All' ? 'All terms' : t}
                  </option>
                ))}
              </select>
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {subjects.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  className={`btn btn-sm ${subjectFilter === subj ? 'btn-primary' : ''}`}
                  onClick={() => setSubjectFilter(subj)}
                >
                  {subj}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Subject</th>
                <th>Assessment</th>
                <th>Score</th>
                <th>Teacher</th>
                <th>Remark</th>
                {canEdit && <th aria-label="Actions" />}
              </tr>
            </thead>
            <tbody>
              {filteredGrades.map((g) => (
                <tr key={g.id}>
                  <td className="num" style={{ whiteSpace: 'nowrap', fontSize: '0.84rem' }}>
                    {g.graded_at}
                  </td>
                  <td style={{ fontWeight: 600 }}>{g.subject}</td>
                  <td>
                    <div>{g.assessment_title}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{g.term}</div>
                  </td>
                  <td className="num" style={{ whiteSpace: 'nowrap' }}>
                    <strong>
                      {g.score}/{g.max_score}
                    </strong>{' '}
                    <span className="tag tag-ok" style={{ marginLeft: 4 }}>
                      {g.letter_grade}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.86rem' }}>{g.teacher_name}</td>
                  <td style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', maxWidth: 280 }}>{g.remark || 'None'}</td>
                  {canEdit && (
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => startEdit(g)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-sm"
                          aria-label={`Remove ${g.assessment_title}`}
                          onClick={() => handleDelete(g.id)}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {filteredGrades.length === 0 && (
                <tr>
                  <td colSpan={canEdit ? 7 : 6} style={{ padding: 20, color: 'var(--text-muted)' }}>
                    No grade entries match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
