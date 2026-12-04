import React from 'react';
import { MoonIcon, SunIcon } from './Icons';

interface LegalPageProps {
  doc: 'privacy' | 'terms';
  onBack: () => void;
  onSwitch: (doc: 'privacy' | 'terms') => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const LegalPage: React.FC<LegalPageProps> = ({ doc, onBack, onSwitch, theme, onToggleTheme }) => {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="site-nav">
        <div className="site-nav-inner">
          <button type="button" className="brand-wordmark" onClick={onBack}>
            Atrium Academy Portal
          </button>
          <div className="site-nav-links">
            <button type="button" className="link-btn" onClick={() => onSwitch('privacy')}>
              Privacy Policy
            </button>
            <button type="button" className="link-btn" onClick={() => onSwitch('terms')}>
              Terms of Service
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
            <button type="button" className="btn btn-sm" onClick={onBack}>
              Return to Portal
            </button>
          </div>
        </div>
      </header>

      <main className="legal-container" style={{ flex: 1 }}>
        <article className="surface legal-article">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '1.75rem' }}>
              {doc === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
            </h1>
            <span className="tag tag-warn">Draft for Legal Review</span>
          </div>

          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Effective Date: [DRAFT FOR REVIEW: Insert adoption date] · Governing Organization: [DRAFT FOR REVIEW: Insert school or district legal name]
          </p>

          {doc === 'privacy' ? (
            <>
              <p>
                This Privacy Policy describes how the Atrium Academy Parent-Teacher Portal software handles account and
                student information in its current implementation. Sections marked as drafts require review and
                completion by the operating school before public deployment.
              </p>

              <h2>1. Information Stored by the Application</h2>
              <ul>
                <li>
                  <strong>Account records:</strong> Name, email address, role (parent, teacher, or administrator),
                  Clerk user ID, optional phone number, and optional faculty subject specialty. Sign-in credentials
                  and session authentication are handled by Clerk.
                </li>
                <li>
                  <strong>Student academic records:</strong> Student name, roll number, date of birth, class assignment,
                  assessment scores, teacher remarks, daily attendance status, absence leave requests, and homework
                  completion status.
                </li>
                <li>
                  <strong>Communications and scheduling:</strong> Direct messages sent between parents and school staff,
                  plus parent-teacher conference bookings and meeting notes.
                </li>
              </ul>

              <h2>2. How Data Is Stored and Protected</h2>
              <ul>
                <li>
                  All application records are stored in a local SQLite database file (<code>data/portal.db</code>) on
                  the host server running this portal.
                </li>
                <li>
                  Session authentication is managed by Clerk. Your browser sends Clerk session tokens with API
                  requests, and theme and sidebar preferences are stored in <code>localStorage</code> under{' '}
                  <code>atrium_theme</code> and <code>atrium_sidebar_collapsed</code>.
                </li>
                <li>
                  This application does not include third-party advertising trackers or external analytics scripts.
                </li>
              </ul>

              <h2>3. Access Controls</h2>
              <p>
                Parent accounts can view records only for students linked to their parent account ID. Teacher and
                administrator accounts can view class rosters, record grades and attendance, and review leave requests
                within their permitted roles.
              </p>

              <h2>4. Retention, Deletion, and Inquiries</h2>
              <p>
                [DRAFT FOR REVIEW: Specify the school&apos;s student record retention schedule, FERPA or local education
                privacy officer contact email, and process for parents to request corrections or account removal.]
              </p>
            </>
          ) : (
            <>
              <p>
                These Terms of Service govern access to the Atrium Academy Parent-Teacher Portal. Clauses marked as drafts
                require review by the operating school before production use.
              </p>

              <h2>1. Permitted Use</h2>
              <p>
                The portal is provided for enrolled families, faculty, and school administrators to review student
                grades, attendance, homework assignments, messages, and conference schedules.
              </p>

              <h2>2. Account Responsibilities</h2>
              <ul>
                <li>
                  Users are responsible for keeping their sign-in credentials confidential and signing out on shared
                  devices.
                </li>
                <li>
                  Self-registration is restricted to parent and teacher accounts. Administrator accounts are provisioned
                  separately by the school.
                </li>
                <li>
                  Parent accounts may submit absence leave notes, track homework, message faculty, and book open
                  conference slots for their linked children.
                </li>
              </ul>

              <h2>3. Accuracy of Academic Records</h2>
              <p>
                Grades, attendance logs, and announcements entered through the portal reflect records maintained by
                classroom teachers and administrators. If you notice a discrepancy in a student record, contact the
                relevant teacher or school office directly.
              </p>

              <h2>4. Demonstration Mode Notice</h2>
              <p>
                When running with seeded demonstration data, the sample names, grades, and messages are simulated for
                evaluation purposes only and do not represent real students.
              </p>

              <h2>5. Governing Terms and Contact</h2>
              <p>
                [DRAFT FOR REVIEW: Insert governing jurisdiction, acceptable use policy reference, service availability
                disclaimers, and school administration contact address.]
              </p>
            </>
          )}
        </article>
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <span>Atrium Academy Parent-Teacher Portal</span>
          <div className="footer-links">
            <button type="button" className="link-btn" onClick={() => onSwitch('privacy')}>
              Privacy Policy
            </button>
            <button type="button" className="link-btn" onClick={() => onSwitch('terms')}>
              Terms of Service
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

