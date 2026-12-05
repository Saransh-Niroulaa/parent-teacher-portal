import React, { useState } from 'react';
import { SignInButton, SignUpButton } from '@clerk/react';
import { MoonIcon, SunIcon } from './Icons';

export const INTENDED_ROLE_KEY = 'atrium_intended_role';

interface LoginViewProps {
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

type PreviewTab = 'grades' | 'attendance' | 'conferences';

export const LoginView: React.FC<LoginViewProps> = ({ onOpenLegal, theme, onToggleTheme }) => {
  const [previewTab, setPreviewTab] = useState<PreviewTab>('grades');
  const [intendedRole, setIntendedRole] = useState<'parent' | 'teacher' | 'admin'>(() => {
    const saved = localStorage.getItem(INTENDED_ROLE_KEY);
    if (saved === 'teacher' || saved === 'admin') return saved;
    return 'parent';
  });

  const selectRole = (role: 'parent' | 'teacher' | 'admin') => {
    setIntendedRole(role);
    localStorage.setItem(INTENDED_ROLE_KEY, role);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="site-nav">
        <div className="site-nav-inner">
          <span className="brand-wordmark">Atrium Academy</span>
          <nav className="site-nav-links" aria-label="Primary links">
            <button type="button" className="link-btn" onClick={() => onOpenLegal('privacy')}>
              Privacy
            </button>
            <button type="button" className="link-btn" onClick={() => onOpenLegal('terms')}>
              Terms
            </button>
            <button
              type="button"
              className="btn btn-sm"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={onToggleTheme}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
            <SignInButton mode="modal">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => localStorage.setItem(INTENDED_ROLE_KEY, intendedRole)}
              >
                Sign in
              </button>
            </SignInButton>
            <SignUpButton mode="modal">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => localStorage.setItem(INTENDED_ROLE_KEY, intendedRole)}
              >
                Sign up
              </button>
            </SignUpButton>
          </nav>
        </div>
      </header>

      <main className="landing-main">
        <div className="landing-hero">
          <h1>Grades, attendance, and teacher communication in one place.</h1>
          <p>
            Parents view their own children&apos;s academic progress, submit absence notes, message teachers, and book
            1-on-1 conferences. Teachers access the classes they teach, open any class roster, record grades, and take
            daily roll call.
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

          <section id="sign-in-panel" className="surface auth-card" aria-label="Account access">
            <h2 style={{ fontSize: '1.3rem' }}>Access your portal</h2>
            <p style={{ marginTop: 6, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Choose whether you are entering as a parent or a teacher, then sign in or create an account.
            </p>

            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                I am signing in as
              </div>
              <div className="role-segmented role-segmented-3" role="group" aria-label="Select portal role">
                <button
                  type="button"
                  className={`role-seg-btn ${intendedRole === 'parent' ? 'active' : ''}`}
                  aria-pressed={intendedRole === 'parent'}
                  onClick={() => selectRole('parent')}
                >
                  Parent
                </button>
                <button
                  type="button"
                  className={`role-seg-btn ${intendedRole === 'teacher' ? 'active' : ''}`}
                  aria-pressed={intendedRole === 'teacher'}
                  onClick={() => selectRole('teacher')}
                >
                  Teacher
                </button>
                <button
                  type="button"
                  className={`role-seg-btn ${intendedRole === 'admin' ? 'active' : ''}`}
                  aria-pressed={intendedRole === 'admin'}
                  onClick={() => selectRole('admin')}
                >
                  Admin
                </button>
              </div>
              <p style={{ marginTop: 8, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                {intendedRole === 'parent'
                  ? 'Parent dashboard shows only your linked children, their grades, attendance, homework, and teacher messages.'
                  : intendedRole === 'teacher'
                    ? 'Teacher dashboard shows the classes you teach. Click any class to view and manage every student in that class.'
                    : 'Admin dashboard shows school-wide metrics, class performance, faculty assignments, user roles, and student enrollment.'}
              </p>
            </div>

            <div className="stack" style={{ gap: 10, marginTop: 18 }}>
              <SignInButton mode="modal">
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  onClick={() => localStorage.setItem(INTENDED_ROLE_KEY, intendedRole)}
                >
                  Sign in as {intendedRole === 'parent' ? 'Parent' : intendedRole === 'teacher' ? 'Teacher' : 'Admin'}
                </button>
              </SignInButton>
              <SignUpButton mode="modal">
                <button
                  type="button"
                  className="btn"
                  style={{ width: '100%' }}
                  onClick={() => localStorage.setItem(INTENDED_ROLE_KEY, intendedRole)}
                >
                  Create {intendedRole === 'parent' ? 'Parent' : intendedRole === 'teacher' ? 'Teacher' : 'Admin'} account
                </button>
              </SignUpButton>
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
