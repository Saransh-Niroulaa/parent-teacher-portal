import { useCallback, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from './api';
import { ConferenceSlot, PortalBootstrap, StudentSummary, User } from './types';
import { LoginView } from './components/LoginView';
import { LegalPage } from './components/LegalPage';
import { OverviewTab } from './components/OverviewTab';
import { GradesTab } from './components/GradesTab';
import { AttendanceTab } from './components/AttendanceTab';
import { AssignmentsTab } from './components/AssignmentsTab';
import { MessagesTab } from './components/MessagesTab';
import { ConferencesTab } from './components/ConferencesTab';
import { DirectoryTab } from './components/DirectoryTab';
import { CloseIcon, MenuIcon } from './components/Icons';

type TabKey =
  | 'overview'
  | 'grades'
  | 'attendance'
  | 'assignments'
  | 'messages'
  | 'conferences'
  | 'directory';

function getLegalDocFromPath(): 'privacy' | 'terms' | null {
  const p = window.location.pathname.toLowerCase();
  if (p === '/privacy') return 'privacy';
  if (p === '/terms') return 'terms';
  return null;
}

export function App() {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(() => getLegalDocFromPath());
  const [bootstrap, setBootstrap] = useState<PortalBootstrap | null>(null);
  const [activeStudentId, setActiveStudentId] = useState<number | null>(null);
  const [summary, setSummary] = useState<StudentSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState<boolean>(false);
  const [conferences, setConferences] = useState<ConferenceSlot[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(Boolean(getStoredToken()));
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setLegalDoc(getLegalDocFromPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openLegal = useCallback((doc: 'privacy' | 'terms') => {
    window.history.pushState({}, '', `/${doc}`);
    setLegalDoc(doc);
    window.scrollTo({ top: 0 });
  }, []);

  const closeLegal = useCallback(() => {
    window.history.pushState({}, '', '/');
    setLegalDoc(null);
    window.scrollTo({ top: 0 });
  }, []);

  const notify = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => {
      setToast((cur) => (cur?.msg === msg ? null : cur));
    }, 3200);
  }, []);

  const loadBootstrap = useCallback(async () => {
    const data = await apiRequest<PortalBootstrap>('/api/portal/bootstrap');
    setBootstrap(data);
    setActiveStudentId((prev) => {
      if (prev && data.students.some((s) => s.id === prev)) return prev;
      return data.students[0]?.id ?? null;
    });
    const confRes = await apiRequest<{ slots: ConferenceSlot[] }>('/api/conferences');
    setConferences(confRes.slots);
    return data;
  }, []);

  const loadStudentSummary = useCallback(async (studentId: number | null) => {
    if (!studentId) {
      setSummary(null);
      return;
    }
    setLoadingSummary(true);
    try {
      const res = await apiRequest<StudentSummary>(`/api/students/${studentId}/summary`);
      setSummary(res);
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    loadBootstrap()
      .catch(() => {
        setStoredToken(null);
        setToken(null);
        setBootstrap(null);
      })
      .finally(() => setLoading(false));
  }, [token, loadBootstrap]);

  useEffect(() => {
    if (token && activeStudentId) {
      loadStudentSummary(activeStudentId).catch((err) => {
        notify(err instanceof Error ? err.message : 'Unable to load student record', true);
      });
    }
  }, [token, activeStudentId, loadStudentSummary, notify]);

  const refreshAll = useCallback(async () => {
    await loadBootstrap();
    if (activeStudentId) {
      await loadStudentSummary(activeStudentId);
    }
  }, [loadBootstrap, loadStudentSummary, activeStudentId]);

  const handleAuthSuccess = (newToken: string, user: User) => {
    setStoredToken(newToken);
    setToken(newToken);
    setActiveTab('overview');
    notify(`Signed in as ${user.name}`);
  };

  const handleLogout = () => {
    setStoredToken(null);
    setToken(null);
    setBootstrap(null);
    setSummary(null);
    setActiveStudentId(null);
    setMobileNavOpen(false);
  };

  if (legalDoc) {
    return <LegalPage doc={legalDoc} onBack={closeLegal} onSwitch={openLegal} />;
  }

  if (!token) {
    return (
      <>
        <LoginView onSuccess={handleAuthSuccess} onOpenLegal={openLegal} />
        {toast && <div className={`toast ${toast.isError ? 'error' : ''}`}>{toast.msg}</div>}
      </>
    );
  }

  if (loading || !bootstrap) {
    return (
      <div className="portal-shell" aria-busy="true" aria-label="Loading portal">
        <aside className="sidebar">
          <div className="sidebar-brand">
            <div className="skeleton" style={{ height: 18, width: 140 }} />
            <div className="skeleton" style={{ height: 12, width: 110, marginTop: 6 }} />
          </div>
          <div className="stack" style={{ gap: 8 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="skeleton" style={{ height: 36, width: '100%' }} />
            ))}
          </div>
        </aside>
        <div className="workspace-column">
          <main className="main-pane">
            <div className="topbar">
              <div className="skeleton" style={{ height: 28, width: 260 }} />
            </div>
            <div className="kpi-strip">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="surface kpi-card">
                  <div className="skeleton" style={{ height: 14, width: '50%' }} />
                  <div className="skeleton" style={{ height: 28, width: '65%', marginTop: 8 }} />
                </div>
              ))}
            </div>
          </main>
        </div>
      </div>
    );
  }

  const { user, students, classes, teachers, parents, announcements, unreadMessages } = bootstrap;
  const activeStudent = students.find((s) => s.id === activeStudentId) || students[0] || null;
  const isStaff = user.role === 'teacher' || user.role === 'admin';

  const navItems: { key: TabKey; label: string; badge?: number; staffOnly?: boolean }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'grades', label: 'Grades' },
    { key: 'attendance', label: 'Attendance and Leave' },
    { key: 'assignments', label: 'Homework' },
    { key: 'messages', label: 'Messages', badge: unreadMessages > 0 ? unreadMessages : undefined },
    { key: 'conferences', label: 'Conferences' },
    { key: 'directory', label: 'Roster and Notices', staffOnly: true },
  ];

  const tabHeadings: Record<TabKey, { title: string; subtitle: string }> = {
    overview: {
      title: activeStudent ? `${activeStudent.name}` : 'Atrium Academy Portal',
      subtitle: activeStudent ? `${activeStudent.class_name}, ${activeStudent.class_room}` : 'Overview',
    },
    grades: {
      title: 'Grades and Progress',
      subtitle: activeStudent ? `Assessment scores and teacher remarks for ${activeStudent.name}` : 'Gradebook',
    },
    attendance: {
      title: 'Attendance and Leave',
      subtitle: activeStudent ? `Daily attendance record and absence notes for ${activeStudent.name}` : 'Register',
    },
    assignments: {
      title: 'Homework',
      subtitle: activeStudent ? `Active and completed assignments for ${activeStudent.class_name}` : 'Assignments',
    },
    messages: {
      title: 'Messages',
      subtitle: 'Direct communication between parents and school staff',
    },
    conferences: {
      title: 'Conferences',
      subtitle: 'Schedule and manage 1-on-1 parent-teacher meetings',
    },
    directory: {
      title: 'Roster and Notices',
      subtitle: 'Student directory, announcements, and enrollment',
    },
  };

  const initials = user.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const selectTab = (key: TabKey) => {
    setActiveTab(key);
    setMobileNavOpen(false);
  };

  return (
    <div className="portal-shell">
      <aside className="sidebar">
        <div className="sidebar-header-row">
          <div className="sidebar-brand">
            <div className="sidebar-brand-title">Atrium Academy</div>
            <div className="sidebar-brand-sub">Parent-Teacher Portal</div>
          </div>
          <button
            type="button"
            className="btn btn-sm mobile-menu-btn"
            aria-expanded={mobileNavOpen}
            aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileNavOpen((v) => !v)}
          >
            {mobileNavOpen ? <CloseIcon /> : <MenuIcon />}
            <span>Menu</span>
          </button>
        </div>

        <div className={`sidebar-collapsible ${mobileNavOpen ? 'open' : ''}`}>
          <nav className="nav-list" aria-label="Portal sections">
            {navItems
              .filter((item) => !item.staffOnly || isStaff)
              .map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`nav-item ${activeTab === item.key ? 'active' : ''}`}
                  onClick={() => selectTab(item.key)}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && <span className="nav-badge num">{item.badge}</span>}
                </button>
              ))}
          </nav>

          <div className="sidebar-footer">
            <div className="user-pill">
              <div className="avatar-circle">{initials}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user.name}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                  {user.role}
                </div>
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={handleLogout}>
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="workspace-column">
        <main className="main-pane">
          <header className="topbar">
            <div>
              <h1 className="page-title">{tabHeadings[activeTab].title}</h1>
              <p className="page-subtitle">{tabHeadings[activeTab].subtitle}</p>
            </div>

            {students.length > 0 && (
              <div className="student-switcher" aria-label="Select student">
                {students.length <= 4 ? (
                  students.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      className={`child-chip ${st.id === activeStudent?.id ? 'active' : ''}`}
                      onClick={() => setActiveStudentId(st.id)}
                    >
                      <span>{st.name}</span>
                      <small>{st.class_name}</small>
                    </button>
                  ))
                ) : (
                  <select
                    aria-label="Select student"
                    className="select"
                    value={activeStudent?.id || ''}
                    onChange={(e) => setActiveStudentId(Number(e.target.value))}
                  >
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} ({st.class_name})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </header>

          {activeTab === 'overview' && (
            <OverviewTab
              user={user}
              student={activeStudent}
              summary={summary}
              loadingSummary={loadingSummary}
              announcements={announcements}
              conferences={conferences}
              onNavigate={(t) => selectTab(t)}
              onRefresh={refreshAll}
              onNotify={notify}
            />
          )}

          {activeTab === 'grades' && activeStudent && (
            <GradesTab
              user={user}
              student={activeStudent}
              grades={summary?.grades || []}
              onRefresh={refreshAll}
              onNotify={notify}
            />
          )}

          {activeTab === 'attendance' && activeStudent && (
            <AttendanceTab
              user={user}
              student={activeStudent}
              allStudents={students}
              attendance={summary?.attendance || []}
              leaveRequests={summary?.leaveRequests || []}
              onRefresh={refreshAll}
              onNotify={notify}
            />
          )}

          {activeTab === 'assignments' && activeStudent && (
            <AssignmentsTab
              user={user}
              student={activeStudent}
              classes={classes}
              assignments={summary?.assignments || []}
              onRefresh={refreshAll}
              onNotify={notify}
            />
          )}

          {activeTab === 'messages' && (
            <MessagesTab
              user={user}
              activeStudent={activeStudent}
              onReadChange={() => {
                loadBootstrap().catch(() => {});
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'conferences' && (
            <ConferencesTab
              user={user}
              students={students}
              activeStudent={activeStudent}
              teachers={teachers}
              slots={conferences}
              onRefresh={refreshAll}
              onNotify={notify}
            />
          )}

          {activeTab === 'directory' && isStaff && (
            <DirectoryTab
              user={user}
              students={students}
              classes={classes}
              parents={parents}
              onRefresh={refreshAll}
              onSelectStudent={(sid) => {
                setActiveStudentId(sid);
                selectTab('overview');
              }}
              onNotify={notify}
            />
          )}

          {!activeStudent && ['grades', 'attendance', 'assignments'].includes(activeTab) && (
            <div className="surface">
              <div className="surface-body" style={{ padding: 32, color: 'var(--text-muted)' }}>
                No students are currently linked to this account. Contact the school office to link an enrollment.
              </div>
            </div>
          )}
        </main>

        <footer className="site-footer">
          <div className="site-footer-inner">
            <span>Atrium Academy Parent-Teacher Portal</span>
            <div className="footer-links">
              <button type="button" className="link-btn" onClick={() => openLegal('privacy')}>
                Privacy Policy
              </button>
              <button type="button" className="link-btn" onClick={() => openLegal('terms')}>
                Terms of Service
              </button>
            </div>
          </div>
        </footer>
      </div>

      {toast && <div className={`toast ${toast.isError ? 'error' : ''}`}>{toast.msg}</div>}
    </div>
  );
}

export default App;
