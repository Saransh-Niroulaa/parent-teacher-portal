import React, { useState } from 'react';
import { apiRequest } from '../api';
import { User } from '../types';

interface LoginViewProps {
  onSuccess: (token: string, user: User) => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
}

const DEMO_ACCOUNTS = [
  {
    label: 'Maya Patel',
    role: 'Parent of Aarav (7B) and Diya (4A)',
    email: 'maya.patel@family.org',
  },
  {
    label: 'Mr. Julian Mercer',
    role: 'Teacher, Mathematics and Homeroom 7B',
    email: 'j.mercer@atrium.edu',
  },
  {
    label: 'Dr. Claire Vance',
    role: 'Administrator, Academic Coordinator',
    email: 'admin@atrium.edu',
  },
];

type PreviewTab = 'grades' | 'attendance' | 'conferences';

export const LoginView: React.FC<LoginViewProps> = ({ onSuccess, onOpenLegal }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [previewTab, setPreviewTab] = useState<PreviewTab>('grades');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('maya.patel@family.org');
  const [password, setPassword] = useState('Portal@2026');
  const [role, setRole] = useState<'parent' | 'teacher'>('parent');
  const [phone, setPhone] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { name, email, password, role, phone, subject_specialty: specialty };
      const res = await apiRequest<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onSuccess(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Check your credentials and try again.');
    } finally {
      setLoading(false);
    }
  };

  const quickDemoLogin = async (demoEmail: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: demoEmail, password: 'Portal@2026' }),
      });
      onSuccess(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="site-nav">
        <div className="site-nav-inner">
          <span className="brand-wordmark">Atrium Academy</span>
          <nav className="site-nav-links" aria-label="Primary links">
            <a href="#sign-in-panel">Sign In</a>
            <button type="button" className="link-btn" onClick={() => onOpenLegal('privacy')}>
              Privacy
            </button>
            <button type="button" className="link-btn" onClick={() => onOpenLegal('terms')}>
              Terms
            </button>
          </nav>
        </div>
      </header>

      <main className="landing-main">
        <div className="landing-hero">
          <h1>Grades, attendance, and teacher communication in one place.</h1>
          <p>
            Parents track academic progress, submit absence notes, message teachers, and book 1-on-1 conferences.
            Faculty manage gradebooks, daily roll calls, homework, and family outreach from the same workspace.
          </p>
        </div>

        <div className="landing-grid">
          <section className="surface preview-frame" aria-label="Interactive product preview">
            <div className="preview-topbar">
              <div>
                <strong style={{ fontSize: '0.9rem' }}>Aarav Patel, Grade 7B</strong>
                <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Simulated demonstration preview
                </span>
              </div>
              <div className="preview-tabs" role="tablist" aria-label="Preview sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === 'grades'}
                  className={`preview-tab ${previewTab === 'grades' ? 'active' : ''}`}
                  onClick={() => setPreviewTab('grades')}
                >
                  Grades
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === 'attendance'}
                  className={`preview-tab ${previewTab === 'attendance' ? 'active' : ''}`}
                  onClick={() => setPreviewTab('attendance')}
                >
                  Attendance
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === 'conferences'}
                  className={`preview-tab ${previewTab === 'conferences' ? 'active' : ''}`}
                  onClick={() => setPreviewTab('conferences')}
                >
                  Conferences
                </button>
              </div>
            </div>

            <div className="surface-body">
              <div className="preview-metrics">
                <div className="preview-metric">
                  <div className="preview-metric-label">Term Average</div>
                  <div className="preview-metric-value num">91.0%</div>
                </div>
                <div className="preview-metric">
                  <div className="preview-metric-label">Attendance</div>
                  <div className="preview-metric-value num">92.9%</div>
                </div>
                <div className="preview-metric">
                  <div className="preview-metric-label">Open Homework</div>
                  <div className="preview-metric-value num">2</div>
                </div>
              </div>

              {previewTab === 'grades' && (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th>Assessment</th>
                        <th>Score</th>
                        <th>Teacher Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td><strong>Mathematics</strong></td>
                        <td>Linear Equations and Proofs</td>
                        <td className="num">94/100 (A)</td>
                        <td style={{ color: 'var(--text-secondary)' }}>Clear multi-step derivations.</td>
                      </tr>
                      <tr>
                        <td><strong>Natural Sciences</strong></td>
                        <td>Cellular Respiration Lab</td>
                        <td className="num">91/100 (A-)</td>
                        <td style={{ color: 'var(--text-secondary)' }}>Detailed observation log.</td>
                      </tr>
                      <tr>
                        <td><strong>Literature</strong></td>
                        <td>Analytical Essay</td>
                        <td className="num">86/100 (B)</td>
                        <td style={{ color: 'var(--text-secondary)' }}>Strong thesis; tighten transitions.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {previewTab === 'attendance' && (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Status</th>
                        <th>Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="num">2026-12-04</td>
                        <td><span className="tag tag-ok">Present</span></td>
                        <td style={{ color: 'var(--text-muted)' }}>None</td>
                      </tr>
                      <tr>
                        <td className="num">2026-11-28</td>
                        <td><span className="tag tag-accent">Excused</span></td>
                        <td>Dental checkup (parent note)</td>
                      </tr>
                      <tr>
                        <td className="num">2026-11-21</td>
                        <td><span className="tag tag-warn">Late</span></td>
                        <td>Arrived 10 mins late (bus delay)</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {previewTab === 'conferences' && (
                <div className="stack" style={{ gap: 10 }}>
                  <div style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong>Mr. Julian Mercer (Mathematics)</strong>
                      <span className="tag tag-ok">Booked</span>
                    </div>
                    <div className="num" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                      2026-12-09 from 15:30 to 15:50, East Hall Room 204
                    </div>
                  </div>
                  <div style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong>Ms. Elena Rostova (Natural Sciences)</strong>
                      <span className="tag tag-neutral">Available</span>
                    </div>
                    <div className="num" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                      2026-12-10 from 15:40 to 16:00, Video Call
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section id="sign-in-panel" className="surface auth-card" aria-label="Account sign in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 18 }}>
              <div>
                <h2 style={{ fontSize: '1.3rem' }}>{mode === 'login' ? 'Sign in' : 'Create account'}</h2>
                <p style={{ marginTop: 4, color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                  {mode === 'login' ? 'Access your family or faculty workspace.' : 'Register a parent or teacher account.'}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login');
                  setError('');
                }}
              >
                {mode === 'login' ? 'Register' : 'Sign in'}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="stack" style={{ gap: 13 }}>
              {mode === 'register' && (
                <>
                  <div className="field">
                    <label htmlFor="reg-name">Full name</label>
                    <input
                      id="reg-name"
                      className="input"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Priya Sharma"
                    />
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="reg-role">Role</label>
                      <select
                        id="reg-role"
                        className="select"
                        value={role}
                        onChange={(e) => setRole(e.target.value as 'parent' | 'teacher')}
                      >
                        <option value="parent">Parent or Guardian</option>
                        <option value="teacher">Teacher or Faculty</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="reg-phone">Phone (optional)</label>
                      <input
                        id="reg-phone"
                        className="input"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="(555) 234-5678"
                      />
                    </div>
                  </div>
                  {role === 'teacher' && (
                    <div className="field">
                      <label htmlFor="reg-spec">Subject specialty</label>
                      <input
                        id="reg-spec"
                        className="input"
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value)}
                        placeholder="Physics, Grade 8"
                      />
                    </div>
                  )}
                </>
              )}

              <div className="field">
                <label htmlFor="auth-email">Email</label>
                <input
                  id="auth-email"
                  type="email"
                  className="input"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="auth-password">Password</label>
                <input
                  id="auth-password"
                  type="password"
                  className="input"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              {error && (
                <div className="tag tag-bad" role="alert" style={{ padding: '8px 12px', whiteSpace: 'normal' }}>
                  {error}
                </div>
              )}

              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Signing in...' : mode === 'login' ? 'Sign in' : 'Create account'}
              </button>
            </form>

            <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Try a simulated demo account (password: Portal@2026)
              </div>
              <div className="demo-list">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    className="demo-item"
                    disabled={loading}
                    onClick={() => quickDemoLogin(acc.email)}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)' }}>{acc.label}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{acc.role}</div>
                    </div>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent)' }}>Use</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <span>Atrium Academy Parent-Teacher Portal</span>
          <div className="footer-links">
            <button type="button" className="link-btn" onClick={() => onOpenLegal('privacy')}>
              Privacy Policy
            </button>
            <button type="button" className="link-btn" onClick={() => onOpenLegal('terms')}>
              Terms of Service
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
