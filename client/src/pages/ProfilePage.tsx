import { FormEvent, useEffect, useState } from 'react';
import { api, ApiError, User } from '../api';
import { PasswordStrength } from '../components/PasswordStrength';

type ProfilePageProps = {
  user: User;
  onBack: () => void;
  onUpdated: (user: User) => void;
  notify: (message: string, type?: 'info' | 'error') => void;
};

export function ProfilePage({ user, onBack, onUpdated, notify }: ProfilePageProps) {
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username ?? '');
  const [email, setEmail] = useState(user.email ?? '');
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');

  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed || trimmed.length < 3 || trimmed.toLowerCase() === (user.username ?? '').toLowerCase()) {
      setUsernameStatus('idle');
      return;
    }
    setUsernameStatus('checking');
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      api<{ data: { available: boolean } }>(`/auth/check-username?username=${encodeURIComponent(trimmed)}`, {
        signal: ctrl.signal,
      })
        .then((res) => setUsernameStatus(res.data.available ? 'available' : 'taken'))
        .catch(() => setUsernameStatus('idle'));
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [username, user.username]);

  const initial = user.name.trim().charAt(0).toUpperCase() || 'U';
  const sessionEnds = user.exp ? new Date(user.exp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '10 hours';

  const handleProfileSave = (e: FormEvent) => {
    e.preventDefault();
    setProfileError('');
    if (usernameStatus === 'taken') {
      setProfileError('This username is already taken, please try another');
      return;
    }
    const cleanEmail = email.trim();
    if (!cleanEmail.toLowerCase().endsWith('@gmail.com') && !(user.role === 'admin' && cleanEmail.toLowerCase() === 'admin@rtocrm.local')) {
      setProfileError('Only @gmail.com email addresses are accepted');
      return;
    }

    setProfileBusy(true);
    api<{ data: User }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ name: name.trim(), username: username.trim(), email: cleanEmail }),
    })
      .then((res) => {
        onUpdated(res.data);
        setUsernameStatus('idle');
        notify('Profile updated');
      })
      .catch((err: ApiError) => setProfileError(err.message))
      .finally(() => setProfileBusy(false));
  };

  const handlePasswordReset = (e: FormEvent) => {
    e.preventDefault();
    setPwError('');
    if (newPassword.length < 8) {
      setPwError('Password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('Passwords do not match');
      return;
    }
    setPwBusy(true);
    api('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ identifier: user.username || user.email, newPassword }),
    })
      .then(() => {
        setNewPassword('');
        setConfirmPassword('');
        notify('Password updated successfully');
      })
      .catch((err: ApiError) => setPwError(err.message))
      .finally(() => setPwBusy(false));
  };

  return (
    <>
      <div className="page-header">
        <div className="profile-header-left">
          <button type="button" className="btn" onClick={onBack}>
            ← Back
          </button>
          <div>
            <h1 className="page-title">User Profile</h1>
            <p className="page-subtitle">Manage your account details, email, and password.</p>
          </div>
        </div>
      </div>

      <div className="profile-grid">
        <section className="master-card">
          <div className="master-card-header">
            <h2 className="master-card-title">Account Overview</h2>
            <span className={`role-badge ${user.role === 'staff' ? 'role-staff' : 'role-admin'}`}>
              {user.role.toUpperCase()}
            </span>
          </div>

          <div className="profile-body">
            <div className="profile-summary">
              <div className="profile-avatar" aria-hidden="true">{initial}</div>
              <div>
                <div className="profile-display-name">{user.name}</div>
                <div className="muted-text mono profile-display-email">
                  {user.email || '—'}
                </div>
              </div>
            </div>

            <div className="profile-meta">
              <div>
                <span className="muted-text">Auto-logout at: </span>
                <strong className="mono">{sessionEnds}</strong>
              </div>
            </div>

            <form className="login-form" onSubmit={handleProfileSave}>
              {profileError && (
                <div className="alert-error" role="alert">
                  <span>{profileError}</span>
                </div>
              )}

              <label className="field">
                <span className="field-label">Full name</span>
                <input
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                />
              </label>

              <label className="field">
                <span className="field-label">Username</span>
                <input
                  className={`input mono ${usernameStatus === 'taken' ? 'input-error' : ''}`}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  minLength={3}
                />
                {usernameStatus === 'taken' && (
                  <span className="field-error">This username is already taken, please try another</span>
                )}
                {usernameStatus === 'available' && (
                  <span className="field-ok">Username is available</span>
                )}
              </label>

              <label className="field">
                <span className="field-label">Email address (@gmail.com)</span>
                <input
                  className="input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </label>

              <div>
                <button type="submit" className="btn btn-primary" disabled={profileBusy}>
                  {profileBusy ? 'Saving…' : 'Save profile'}
                </button>
              </div>
            </form>
          </div>
        </section>

        <section className="master-card">
          <div className="master-card-header">
            <h2 className="master-card-title">Change / Reset Password</h2>
          </div>

          <div className="profile-body">
            <form className="login-form" onSubmit={handlePasswordReset}>
              {pwError && (
                <div className="alert-error" role="alert">
                  <span>{pwError}</span>
                </div>
              )}

              <label className="field">
                <span className="field-label">New password</span>
                <div className="password-wrap">
                  <input
                    className="input"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="At least 8 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <PasswordStrength password={newPassword} />
              </label>

              <label className="field">
                <span className="field-label">Confirm new password</span>
                <input
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </label>

              <div>
                <button type="submit" className="btn btn-primary" disabled={pwBusy}>
                  {pwBusy ? 'Updating…' : 'Update password'}
                </button>
              </div>
            </form>
          </div>
        </section>
      </div>
    </>
  );
}
