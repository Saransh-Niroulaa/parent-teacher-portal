import { useCallback, useEffect, useState } from 'react';
import { Show, UserButton, useAuth } from '@clerk/react';
import { apiRequest, setTokenGetter } from './api';
import { ConferenceSlot, PortalBootstrap, Student, StudentSummary, User } from './types';
import { INTENDED_ROLE_KEY, LoginView } from './components/LoginView';
import { LegalPage } from './components/LegalPage';
import { OverviewTab } from './components/OverviewTab';
import { AdminDashboardTab } from './components/AdminDashboardTab';
import { GradesTab } from './components/GradesTab';
import { AttendanceTab } from './components/AttendanceTab';
import { AssignmentsTab } from './components/AssignmentsTab';
import { MessagesTab } from './components/MessagesTab';
import { ConferencesTab } from './components/ConferencesTab';
import { DirectoryTab } from './components/DirectoryTab';
import { CloseIcon, MenuIcon, MoonIcon, SidebarIcon, SunIcon } from './components/Icons';

type TabKey =
  | 'overview'
  | 'grades'
  | 'attendance'
  | 'assignments'
  | 'messages'
  | 'conferences'
  | 'directory';

type ThemeMode = 'light' | 'dark';
const THEME_KEY = 'atrium_theme';
const SIDEBAR_KEY = 'atrium_sidebar_collapsed';

function getInitialTheme(): ThemeMode {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function getLegalDocFromPath(): 'privacy' | 'terms' | null {
  const p = window.location.pathname.toLowerCase();
  if (p === '/privacy') return 'privacy';
  if (p === '/terms') return 'terms';
  return null;
}

export function App() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    () => localStorage.getItem(SIDEBAR_KEY) === 'true'
  );
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(() => getLegalDocFromPath());
  const [bootstrap, setBootstrap] = useState<PortalBootstrap | null>(null);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [activeClassId, setActiveClassId] = useState<number | null>(null);
  const [activeStudentId, setActiveStudentId] = useState<number | null>(null);
  const [summary, setSummary] = useState<StudentSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState<boolean>(false);
  const [conferences, setConferences] = useState<ConferenceSlot[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [switchingRole, setSwitchingRole] = useState<boolean>(false);

  // Parent child-linking form state
  const [showLinkChild, setShowLinkChild] = useState(false);
  const [linkRoll, setLinkRoll] = useState('');
  const [linkDob, setLinkDob] = useState('');
  const [linkingChild, setLinkingChild] = useState(false);

  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  useEffect(() => {
    setTokenGetter(getToken);
  }, [getToken]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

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

  const syncClassAndStudent = useCallback((data: PortalBootstrap) => {
    const firstClassId = data.classes[0]?.id ?? null;
    setActiveClassId((prevClass) => {
      const resolvedClass =
        prevClass && data.classes.some((c) => c.id === prevClass) ? prevClass : firstClassId;

      setActiveStudentId((prevStudent) => {
        if (data.user.role === 'parent') {
          if (prevStudent && data.students.some((s) => s.id === prevStudent)) return prevStudent;
          return data.students[0]?.id ?? null;
        }
        const classStudents = resolvedClass
          ? data.students.filter((s) => s.class_id === resolvedClass)
          : data.students;
        if (prevStudent && classStudents.some((s) => s.id === prevStudent)) return prevStudent;
        return classStudents[0]?.id ?? data.students[0]?.id ?? null;
      });

      return resolvedClass;
    });
  }, []);

  const loadBootstrap = useCallback(async () => {
    setBootstrapError(null);
    let data = await apiRequest<PortalBootstrap>('/api/portal/bootstrap');

    const intended = localStorage.getItem(INTENDED_ROLE_KEY);
    if (intended === 'parent' || intended === 'teacher' || intended === 'admin') {
      localStorage.removeItem(INTENDED_ROLE_KEY);
      if (intended !== data.user.role) {
        await apiRequest<{ user: User }>('/api/auth/role', {
          method: 'POST',
          body: JSON.stringify({ role: intended }),
        });
        data = await apiRequest<PortalBootstrap>('/api/portal/bootstrap');
      }
    }

    setBootstrap(data);
    syncClassAndStudent(data);
    const confRes = await apiRequest<{ slots: ConferenceSlot[] }>('/api/conferences');
    setConferences(confRes.slots);
    return data;
  }, [syncClassAndStudent]);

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
    if (!isLoaded) return;
    if (!isSignedIn) {
      setBootstrap(null);
      setBootstrapError(null);
      setSummary(null);
      setActiveStudentId(null);
      setActiveClassId(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    loadBootstrap()
      .catch((err) => {
        setBootstrapError(err instanceof Error ? err.message : 'Unable to connect to the portal backend.');
      })
      .finally(() => setLoading(false));
  }, [isLoaded, isSignedIn, loadBootstrap]);

  useEffect(() => {
    if (isSignedIn && activeStudentId) {
      loadStudentSummary(activeStudentId).catch((err) => {
        notify(err instanceof Error ? err.message : 'Unable to load student record', true);
      });
    } else {
      setSummary(null);
    }
  }, [isSignedIn, activeStudentId, loadStudentSummary, notify]);

  const refreshAll = useCallback(async () => {
    await loadBootstrap();
    if (activeStudentId) {
      await loadStudentSummary(activeStudentId);
    }
  }, [loadBootstrap, loadStudentSummary, activeStudentId]);

  const handleRoleSwitch = async (nextRole: 'parent' | 'teacher' | 'admin') => {
    if (bootstrap?.user.role === nextRole) return;
    setSwitchingRole(true);
    try {
      await apiRequest<{ user: User }>('/api/auth/role', {
        method: 'POST',
        body: JSON.stringify({ role: nextRole }),
      });
      setActiveTab('overview');
      await loadBootstrap();
      const label = nextRole === 'admin' ? 'Admin' : nextRole === 'teacher' ? 'Teacher' : 'Parent';
      notify(`Switched to ${label} view`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to switch role', true);
    } finally {
      setSwitchingRole(false);
    }
  };

  const handleLinkChild = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkingChild(true);
    try {
      const res = await apiRequest<{ student: Student }>('/api/parent/link-student', {
        method: 'POST',
        body: JSON.stringify({ roll_number: linkRoll, dob: linkDob }),
      });
      setLinkRoll('');
      setLinkDob('');
      setShowLinkChild(false);
      await loadBootstrap();
      setActiveStudentId(res.student.id);
      notify(`Linked ${res.student.name} to your parent account`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to link child', true);
    } finally {
      setLinkingChild(false);
    }
  };

  if (legalDoc) {
    return (
      <LegalPage
        doc={legalDoc}
        onBack={closeLegal}
        onSwitch={openLegal}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  const loadingSkeleton = (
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

  if (!isLoaded) {
    return loadingSkeleton;
  }

  return (
    <>
      <Show when="signed-out">
        <LoginView onOpenLegal={openLegal} theme={theme} onToggleTheme={toggleTheme} />
      </Show>

      <Show when="signed-in">
        {bootstrapError ? (
          <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            <header className="site-nav">
              <div className="site-nav-inner">
                <span className="brand-wordmark">Atrium Academy</span>
                <div className="site-nav-links">
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                    onClick={toggleTheme}
                  >
                    {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
                    <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
                  </button>
                  <UserButton />
                </div>
              </div>
            </header>
            <main className="legal-container" style={{ flex: 1 }}>
              <div className="surface surface-body stack" style={{ gap: 14 }}>
                <h1 style={{ fontSize: '1.35rem' }}>
                  {bootstrapError.includes('CLERK_SECRET_KEY')
                    ? 'Server Clerk configuration required'
                    : 'Unable to connect to portal'}
                </h1>
                <p style={{ color: 'var(--text-secondary)' }}>{bootstrapError}</p>
                {bootstrapError.includes('CLERK_SECRET_KEY') && (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                    Copy <code>.env.example</code> to <code>.env</code>, set <code>CLERK_SECRET_KEY</code> from the
                    Clerk Dashboard (<code>app_3N18HqVkEjxq3Ge8RdrB532NdyE</code>), and restart the server.
                  </p>
                )}
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setLoading(true);
                      loadBootstrap()
                        .catch((err) => {
                          setBootstrapError(err instanceof Error ? err.message : 'Unable to connect.');
                        })
                        .finally(() => setLoading(false));
                    }}
                  >
                    Retry connection
                  </button>
                </div>
              </div>
            </main>
          </div>
        ) : loading || !bootstrap ? (
          loadingSkeleton
        ) : (
          (() => {
            const { user, students, classes, teachers, parents, announcements, unreadMessages } = bootstrap;
            const isStaff = user.role === 'teacher' || user.role === 'admin';
            const selectedClass = isStaff
              ? classes.find((c) => c.id === activeClassId) || classes[0] || null
              : null;
            const classStudents = selectedClass
              ? students.filter((s) => s.class_id === selectedClass.id)
              : students;
            const activeStudent =
              (isStaff
                ? classStudents.find((s) => s.id === activeStudentId) || classStudents[0]
                : students.find((s) => s.id === activeStudentId) || students[0]) || null;

            const handleSelectClass = (classId: number) => {
              setActiveClassId(classId);
              const firstInClass = students.find((s) => s.class_id === classId);
              if (firstInClass) {
                setActiveStudentId(firstInClass.id);
              } else {
                setActiveStudentId(null);
              }
            };

            const handleSelectStudentFromTable = (
              studentId: number,
              targetTab?: 'overview' | 'grades' | 'attendance' | 'assignments' | 'messages'
            ) => {
              const target = students.find((s) => s.id === studentId);
              if (target) {
                setActiveClassId(target.class_id);
              }
              setActiveStudentId(studentId);
              if (targetTab) {
                setActiveTab(targetTab);
                setMobileNavOpen(false);
              }
            };

            const navItems: { key: TabKey; label: string; badge?: number; staffOnly?: boolean }[] = [
              { key: 'overview', label: user.role === 'admin' ? 'Admin Dashboard' : 'Overview' },
              { key: 'grades', label: 'Grades' },
              { key: 'attendance', label: 'Attendance and Leave' },
              { key: 'assignments', label: 'Homework' },
              { key: 'messages', label: 'Messages', badge: unreadMessages > 0 ? unreadMessages : undefined },
              { key: 'conferences', label: 'Conferences' },
              { key: 'directory', label: 'Roster and Notices', staffOnly: true },
            ];

            const tabHeadings: Record<TabKey, { title: string; subtitle: string }> = {
              overview: {
                title: user.role === 'admin'
                  ? 'Admin Dashboard'
                  : isStaff
                    ? selectedClass
                      ? `${selectedClass.name} Overview`
                      : 'Teacher Dashboard'
                    : activeStudent
                      ? `${activeStudent.name}`
                      : 'Parent Dashboard',
                subtitle: user.role === 'admin'
                  ? 'School-wide operations, faculty assignments, classes, and approvals'
                  : isStaff
                    ? selectedClass
                      ? `${selectedClass.teaching_subject || 'Class'} · ${selectedClass.room}`
                      : 'Select a class to inspect students'
                    : activeStudent
                      ? `${activeStudent.class_name}, ${activeStudent.class_room}`
                      : 'Your children',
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

            const selectTab = (key: TabKey) => {
              setActiveTab(key);
              setMobileNavOpen(false);
            };

            return (
              <div className={`portal-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
                <aside className="sidebar">
                  <div className="sidebar-header-row">
                    <div className="sidebar-brand">
                      <div className="sidebar-brand-title">Atrium Academy</div>
                      <div className="sidebar-brand-sub">Parent-Teacher Portal</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm desktop-sidebar-btn"
                      aria-expanded={!sidebarCollapsed}
                      aria-label="Collapse sidebar"
                      title="Collapse sidebar"
                      onClick={toggleSidebarCollapsed}
                    >
                      <SidebarIcon />
                    </button>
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
                      <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                          Portal view
                        </div>
                        <div className="role-segmented role-segmented-3" role="group" aria-label="Switch portal role">
                          <button
                            type="button"
                            className={`role-seg-btn ${user.role === 'parent' ? 'active' : ''}`}
                            disabled={switchingRole}
                            onClick={() => handleRoleSwitch('parent')}
                          >
                            Parent
                          </button>
                          <button
                            type="button"
                            className={`role-seg-btn ${user.role === 'teacher' ? 'active' : ''}`}
                            disabled={switchingRole}
                            onClick={() => handleRoleSwitch('teacher')}
                          >
                            Teacher
                          </button>
                          <button
                            type="button"
                            className={`role-seg-btn ${user.role === 'admin' ? 'active' : ''}`}
                            disabled={switchingRole}
                            onClick={() => handleRoleSwitch('admin')}
                          >
                            Admin
                          </button>
                        </div>
                      </div>

                      <div className="user-pill">
                        <UserButton />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {user.name}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                            {user.role}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm"
                        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                        onClick={toggleTheme}
                      >
                        {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
                        <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
                      </button>
                    </div>
                  </div>
                </aside>

                <div className="workspace-column">
                  <main className="main-pane">
                    <header className="topbar">
                      <div className="topbar-left">
                        {sidebarCollapsed && (
                          <button
                            type="button"
                            className="btn btn-sm desktop-sidebar-btn"
                            aria-expanded={!sidebarCollapsed}
                            aria-label="Expand sidebar"
                            title="Expand sidebar"
                            onClick={toggleSidebarCollapsed}
                          >
                            <SidebarIcon />
                            <span>Sidebar</span>
                          </button>
                        )}
                        <div>
                          <h1 className="page-title">{tabHeadings[activeTab].title}</h1>
                          <p className="page-subtitle">{tabHeadings[activeTab].subtitle}</p>
                        </div>
                      </div>

                      {!(user.role === 'admin' && activeTab === 'overview') && (
                        <div className="student-switcher">
                          {isStaff && classes.length > 0 && (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} aria-label="Select class">
                              {classes.map((cls) => (
                                <button
                                  key={cls.id}
                                  type="button"
                                  className={`child-chip ${cls.id === selectedClass?.id ? 'active' : ''}`}
                                  onClick={() => handleSelectClass(cls.id)}
                                >
                                  <span>{cls.name}</span>
                                </button>
                              ))}
                            </div>
                          )}

                          {!isStaff && students.length > 0 && (
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }} aria-label="Select child">
                              {students.map((st) => (
                                <button
                                  key={st.id}
                                  type="button"
                                  className={`child-chip ${st.id === activeStudent?.id ? 'active' : ''}`}
                                  onClick={() => setActiveStudentId(st.id)}
                                >
                                  <span>{st.name}</span>
                                  <small>{st.class_name}</small>
                                </button>
                              ))}
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => setShowLinkChild((v) => !v)}
                              >
                                {showLinkChild ? 'Close' : '+ Link child'}
                              </button>
                            </div>
                          )}

                          {isStaff && classStudents.length > 0 && (
                            <select
                              aria-label="Select student in class"
                              className="select"
                              style={{ width: 'auto', minWidth: 190 }}
                              value={activeStudent?.id || ''}
                              onChange={(e) => setActiveStudentId(Number(e.target.value))}
                            >
                              {classStudents.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {st.name} ({st.roll_number})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}
                    </header>

                    {user.role === 'parent' && (students.length === 0 || showLinkChild) && (
                      <div className="surface" style={{ marginBottom: 20 }}>
                        <div className="surface-header">
                          <div>
                            <h2 style={{ fontSize: '1.05rem' }}>Link your child to this parent account</h2>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', marginTop: 2 }}>
                              Parents only see their own linked children. Enter your child&apos;s roll number and date of birth to link their record.
                            </p>
                          </div>
                        </div>
                        <form onSubmit={handleLinkChild} className="surface-body stack" style={{ gap: 14 }}>
                          <div className="form-grid">
                            <div className="field">
                              <label htmlFor="link-roll">Student roll number</label>
                              <input
                                id="link-roll"
                                className="input"
                                required
                                value={linkRoll}
                                onChange={(e) => setLinkRoll(e.target.value)}
                                placeholder="ATR-7B-014"
                              />
                            </div>
                            <div className="field">
                              <label htmlFor="link-dob">Date of birth</label>
                              <input
                                id="link-dob"
                                type="date"
                                className="input"
                                required
                                value={linkDob}
                                onChange={(e) => setLinkDob(e.target.value)}
                              />
                            </div>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Sample students:</span>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => {
                                  setLinkRoll('ATR-7B-014');
                                  setLinkDob('2013-05-18');
                                }}
                              >
                                Aarav Patel (7B)
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => {
                                  setLinkRoll('ATR-4A-009');
                                  setLinkDob('2016-09-02');
                                }}
                              >
                                Diya Patel (4A)
                              </button>
                            </div>
                            <button type="submit" className="btn btn-primary btn-sm" disabled={linkingChild}>
                              {linkingChild ? 'Linking...' : 'Link child'}
                            </button>
                          </div>
                        </form>
                      </div>
                    )}

                    {activeTab === 'overview' && user.role === 'admin' && (
                      <AdminDashboardTab
                        currentUser={user}
                        announcements={announcements}
                        onSelectClass={handleSelectClass}
                        onNavigate={(t) => selectTab(t)}
                        onRefreshBootstrap={refreshAll}
                        onNotify={notify}
                      />
                    )}

                    {activeTab === 'overview' && user.role !== 'admin' && (
                      <OverviewTab
                        user={user}
                        classes={classes}
                        activeClassId={selectedClass?.id ?? null}
                        onSelectClass={handleSelectClass}
                        allStudents={students}
                        student={activeStudent}
                        onSelectStudent={handleSelectStudentFromTable}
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
                        classes={classes}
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
                        onSelectStudent={(sid) => handleSelectStudentFromTable(sid, 'overview')}
                        onNotify={notify}
                      />
                    )}

                    {!activeStudent && ['grades', 'attendance', 'assignments'].includes(activeTab) && (
                      <div className="surface">
                        <div className="surface-body" style={{ padding: 32, color: 'var(--text-muted)' }}>
                          {isStaff
                            ? 'No students are enrolled in this class yet.'
                            : 'No students are currently linked to this parent account. Link a child from Overview to view their records.'}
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
              </div>
            );
          })()
        )}
      </Show>

      {toast && (
        <div role="status" aria-live="polite" className={`toast ${toast.isError ? 'error' : ''}`}>
          {toast.msg}
        </div>
      )}
    </>
  );
}

export default App;
