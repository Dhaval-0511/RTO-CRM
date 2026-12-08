import { useCallback, useEffect, useState } from 'react';
import { api, setUnauthorizedHandler, User } from './api';
import { ToastItem, ToastList } from './components/Toast';
import { CasesPage } from './pages/CasesPage';
import { LoginPage } from './pages/LoginPage';
import { MastersPage } from './pages/MastersPage';
import { ProfilePage } from './pages/ProfilePage';

type View = 'cases' | 'masters' | 'profile';

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [view, setView] = useState<View>('cases');
  const [prevView, setPrevView] = useState<'cases' | 'masters'>('cases');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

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

  const openView = (next: View) => {
    if (next === 'profile' && view !== 'profile') {
      setPrevView(view);
    }
    setView(next);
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

  const initial = user.name.trim().charAt(0).toUpperCase() || 'U';
  const isStaff = user.role === 'staff';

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
              Finance &amp; Agents
            </button>
            <button
              className={`nav-tab ${view === 'profile' ? 'active' : ''}`}
              onClick={() => openView('profile')}
            >
              Profile
            </button>
          </nav>

          <div className="topbar-user">
            <button
              type="button"
              className={`user-pill user-pill-btn ${view === 'profile' ? 'active' : ''}`}
              onClick={() => openView('profile')}
              title="Open User Profile"
            >
              <span className="user-avatar" aria-hidden="true">{initial}</span>
              <span className="user-name">{user.name}</span>
              <span className="role-badge">{user.role}</span>
            </button>
            <button
              className="btn btn-sm"
              onClick={() => api('/auth/logout', { method: 'POST' }).finally(() => setUser(null))}
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {view === 'cases' && <CasesPage isStaff={isStaff} notify={notify} />}
        {view === 'masters' && <MastersPage isStaff={isStaff} notify={notify} />}
        {view === 'profile' && (
          <ProfilePage
            user={user}
            onBack={() => setView(prevView)}
            onUpdated={setUser}
            notify={notify}
          />
        )}
      </main>

      <ToastList toasts={toasts} />
    </>
  );
}
