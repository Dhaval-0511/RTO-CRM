import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { api, setUnauthorizedHandler, User } from './api';
import { ToastItem, ToastList } from './components/Toast';
import { LoginPage } from './pages/LoginPage';

const CasesPage = lazy(() => import('./pages/CasesPage').then((m) => ({ default: m.CasesPage })));
const MastersPage = lazy(() => import('./pages/MastersPage').then((m) => ({ default: m.MastersPage })));
const ReportPage = lazy(() => import('./pages/ReportPage').then((m) => ({ default: m.ReportPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));

type View = 'cases' | 'masters' | 'report' | 'users' | 'profile';

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [view, setView] = useState<View>('cases');
  const [prevView, setPrevView] = useState<'cases' | 'masters' | 'report' | 'users'>('cases');
  const [menuOpen, setMenuOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const menuRef = useRef<HTMLDivElement>(null);

  const notify = useCallback((message: string, type: 'info' | 'error' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setMenuOpen(false);
      notify('Session expired. Please sign in again.', 'error');
    });
    return () => setUnauthorizedHandler(null);
  }, [notify]);

  useEffect(() => {
    api<{ data: User }>('/auth/me')
      .then((res) => setUser(res.data))
      .catch(() => setUser(null));
  }, []);

  useEffect(() => {
    if (!user) return;
    const syncRole = () => {
      api<{ data: User }>('/auth/me')
        .then((res) => {
          setUser((prev) => {
            if (!prev) return res.data;
            if (prev.role !== res.data.role || prev.name !== res.data.name || prev.email !== res.data.email) {
              if (prev.role !== res.data.role) {
                notify(`Your role was updated to ${res.data.role.toUpperCase()}`);
              }
              return res.data;
            }
            return prev;
          });
        })
        .catch(() => undefined);
    };
    window.addEventListener('focus', syncRole);
    return () => window.removeEventListener('focus', syncRole);
  }, [Boolean(user), notify]);

  useEffect(() => {
    if (!user?.exp) return;
    const msLeft = user.exp - Date.now();
    if (msLeft <= 0) {
      api('/auth/logout', { method: 'POST' }).finally(() => {
        setUser(null);
        notify('Session expired after 10 hours. Please sign in again.', 'error');
      });
      return;
    }
    const timer = setTimeout(() => {
      api('/auth/logout', { method: 'POST' }).finally(() => {
        setUser(null);
        notify('Session expired after 10 hours. Please sign in again.', 'error');
      });
    }, msLeft);
    return () => clearTimeout(timer);
  }, [user, notify]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const openView = (next: View) => {
    if (next === 'profile' && view !== 'profile') {
      setPrevView(view);
    }
    setView(next);
    setMenuOpen(false);
  };

  const handleLogout = () => {
    setMenuOpen(false);
    api('/auth/logout', { method: 'POST' }).finally(() => setUser(null));
  };

  if (user === undefined) {
    return (
      <div className="app-loading">
        <div className="spinner" />
        <span>Loading RTO Work CRM…</span>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginPage
          onDone={(u) => {
            setView('cases');
            setUser(u);
          }}
        />
        <ToastList toasts={toasts} />
      </>
    );
  }

  const isStaff = user.role === 'staff';
  const roleLabel = user.role === 'staff' ? 'STAFF' : 'ADMIN';

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-brand">
            <span className="brand-badge brand-badge-sm" aria-hidden="true">RTO</span>
            <span>RTO Work CRM</span>
          </div>

          <nav className="topbar-nav" aria-label="Primary navigation">
            <button
              className={`nav-tab ${view === 'cases' ? 'active' : ''}`}
              onClick={() => openView('cases')}
            >
              Cases
            </button>
            <button
              className={`nav-tab ${view === 'masters' ? 'active' : ''}`}
              onClick={() => openView('masters')}
            >
              Finance, Agents &amp; Dealers
            </button>
            <button
              className={`nav-tab ${view === 'report' ? 'active' : ''}`}
              onClick={() => openView('report')}
            >
              Report
            </button>
            {!isStaff && (
              <button
                className={`nav-tab ${view === 'users' ? 'active' : ''}`}
                onClick={() => openView('users')}
              >
                Users
              </button>
            )}
          </nav>

          <div className="topbar-user" ref={menuRef}>
            <button
              type="button"
              className={`profile-circle-btn ${menuOpen || view === 'profile' ? 'active' : ''}`}
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              title="Account menu"
            >
              {roleLabel}
            </button>

            {menuOpen && (
              <div className="profile-dropdown" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={() => openView('profile')}
                >
                  Profile
                </button>
                <div className="dropdown-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item dropdown-item-danger"
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="main-container">
        <Suspense
          fallback={
            <div className="page-loading">
              <div className="spinner" />
              <span>Loading view…</span>
            </div>
          }
        >
          {view === 'cases' && <CasesPage isStaff={isStaff} notify={notify} />}
          {view === 'masters' && <MastersPage isStaff={isStaff} isAdmin={!isStaff} notify={notify} />}
          {view === 'report' && <ReportPage isAdmin={!isStaff} />}
          {view === 'users' && !isStaff && <UsersPage currentUserId={user.id} notify={notify} />}
          {view === 'profile' && (
            <ProfilePage
              user={user}
              onBack={() => setView(prevView)}
              onUpdated={setUser}
              notify={notify}
            />
          )}
        </Suspense>
      </main>

      <ToastList toasts={toasts} />
    </>
  );
}
