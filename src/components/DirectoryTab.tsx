import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { SchoolClass, Student, User } from '../types';

interface DirectoryTabProps {
  user: User;
  students: Student[];
  classes: SchoolClass[];
  parents: User[];
  onRefresh: () => void;
  onSelectStudent: (studentId: number) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const DirectoryTab: React.FC<DirectoryTabProps> = ({
  user,
  students,
  classes,
  parents,
  onRefresh,
  onSelectStudent,
  onNotify,
}) => {
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annClassId, setAnnClassId] = useState<string>('');
  const [annPriority, setAnnPriority] = useState<'Normal' | 'Important' | 'Urgent'>('Normal');
  const [postingAnn, setPostingAnn] = useState(false);

  const [stName, setStName] = useState('');
  const [stRoll, setStRoll] = useState('');
  const [stClassId, setStClassId] = useState<number>(classes[0]?.id || 1);
  const [stParentId, setStParentId] = useState<number>(parents[0]?.id || 0);
  const [stDob, setStDob] = useState('2014-04-12');
  const [stHouse, setStHouse] = useState('Cedar');
  const [enrolling, setEnrolling] = useState(false);

  useEffect(() => {
    if (!stClassId && classes.length > 0) setStClassId(classes[0].id);
  }, [classes, stClassId]);

  useEffect(() => {
    if (!stParentId && parents.length > 0) setStParentId(parents[0].id);
  }, [parents, stParentId]);

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostingAnn(true);
    try {
      await apiRequest('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({
          class_id: annClassId ? Number(annClassId) : null,
          title: annTitle,
          body: annBody,
          priority: annPriority,
        }),
      });
      setAnnTitle('');
      setAnnBody('');
      onNotify('Announcement published');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to publish announcement', true);
    } finally {
      setPostingAnn(false);
    }
  };

  const handleEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnrolling(true);
    try {
      await apiRequest('/api/admin/students', {
        method: 'POST',
        body: JSON.stringify({
          name: stName,
          roll_number: stRoll,
          class_id: stClassId,
          parent_id: stParentId,
          dob: stDob,
          house: stHouse,
        }),
      });
      setStName('');
      setStRoll('');
      onNotify(`Enrolled ${stName}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to enroll student', true);
    } finally {
      setEnrolling(false);
    }
  };

  return (
    <div className="stack">
      <div className="surface">
        <div className="surface-header">
          <h2 style={{ fontSize: '1.05rem' }}>Student and Family Roster</h2>
          <span className="tag tag-neutral num">{students.length} enrolled</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Roll No.</th>
                <th>Student</th>
                <th>Class and Room</th>
                <th>Parent or Guardian</th>
                <th>Contact</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {students.map((st) => (
                <tr key={st.id}>
                  <td className="num">{st.roll_number}</td>
                  <td>
                    <strong>{st.name}</strong>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>House {st.house}</div>
                  </td>
                  <td>
                    <div>{st.class_name}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{st.class_room}</div>
                  </td>
                  <td>{st.parent_name}</td>
                  <td style={{ fontSize: '0.84rem' }}>
                    <div>{st.parent_email}</div>
                    <div className="num" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {st.parent_phone || 'None'}
                    </div>
                  </td>
                  <td>
                    <button type="button" className="btn btn-sm" onClick={() => onSelectStudent(st.id)}>
                      View student
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="two-col-grid">
        <div className="surface">
          <div className="surface-header">
            <h2 style={{ fontSize: '1.05rem' }}>Publish Announcement</h2>
          </div>
          <form onSubmit={handlePublishAnnouncement} className="surface-body stack" style={{ gap: 13 }}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="ann-scope">Audience</label>
                <select id="ann-scope" className="select" value={annClassId} onChange={(e) => setAnnClassId(e.target.value)}>
                  <option value="">All School</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="ann-prio">Priority</label>
                <select
                  id="ann-prio"
                  className="select"
                  value={annPriority}
                  onChange={(e) => setAnnPriority(e.target.value as 'Normal' | 'Important' | 'Urgent')}
                >
                  <option value="Normal">Normal</option>
                  <option value="Important">Important</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="ann-title">Headline</label>
              <input
                id="ann-title"
                className="input"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Science Fair Project Guidelines"
              />
            </div>
            <div className="field">
              <label htmlFor="ann-body">Message details</label>
              <textarea
                id="ann-body"
                className="textarea"
                required
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={postingAnn}>
              {postingAnn ? 'Publishing...' : 'Publish announcement'}
            </button>
          </form>
        </div>

        {user.role === 'admin' && (
          <div className="surface">
            <div className="surface-header">
              <h2 style={{ fontSize: '1.05rem' }}>Enroll New Student</h2>
            </div>
            <form onSubmit={handleEnrollStudent} className="surface-body stack" style={{ gap: 13 }}>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="st-name">Student name</label>
                  <input id="st-name" className="input" required value={stName} onChange={(e) => setStName(e.target.value)} placeholder="Noah Brooks" />
                </div>
                <div className="field">
                  <label htmlFor="st-roll">Roll number</label>
                  <input id="st-roll" className="input" required value={stRoll} onChange={(e) => setStRoll(e.target.value)} placeholder="ATR-7B-021" />
                </div>
                <div className="field">
                  <label htmlFor="st-class">Class</label>
                  <select id="st-class" className="select" value={stClassId} onChange={(e) => setStClassId(Number(e.target.value))}>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="st-parent">Parent account</label>
                  <select id="st-parent" className="select" value={stParentId} onChange={(e) => setStParentId(Number(e.target.value))}>
                    {parents.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="st-dob">Date of birth</label>
                  <input id="st-dob" type="date" className="input" required value={stDob} onChange={(e) => setStDob(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="st-house">House</label>
                  <select id="st-house" className="select" value={stHouse} onChange={(e) => setStHouse(e.target.value)}>
                    <option value="Cedar">Cedar</option>
                    <option value="Maple">Maple</option>
                    <option value="Birch">Birch</option>
                  </select>
                </div>
              </div>
              <button type="submit" className="btn btn-primary" disabled={enrolling || parents.length === 0}>
                {enrolling ? 'Enrolling...' : 'Add student'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
