import { FormEvent, useEffect, useState } from 'react';
import { api, ApiError, User } from '../api';
import { PasswordStrength } from '../components/PasswordStrength';

type AuthMode = 'login' | 'signup' | 'reset';

export function LoginPage({ onDone }: { onDone: (user: User) => void }) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode !== 'signup') return;
    const trimmed = username.trim();
    if (trimmed.length < 3) {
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
  }, [username, mode]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setSuccess('');
    setFieldErrors({});
    setUsernameStatus('idle');
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setFieldErrors({});

    if (mode === 'signup') {
      if (usernameStatus === 'taken') {
        setFieldErrors({ username: 'This username is already taken, please try another' });
        return;
      }
      if (!email.trim().toLowerCase().endsWith('@gmail.com')) {
        setFieldErrors({ email: 'Only @gmail.com email addresses are accepted' });
        return;
      }
      if (password.length < 8) {
        setFieldErrors({ password: 'Password must be at least 8 characters' });
        return;
      }
      if (password !== confirmPassword) {
        setFieldErrors({ confirmPassword: 'Passwords do not match' });
        return;
      }
    }

    if (mode === 'reset') {
      if (identifier.includes('@') && !identifier.trim().toLowerCase().endsWith('@gmail.com') && identifier.trim().toLowerCase() !== 'admin@rtocrm.local') {
        setFieldErrors({ identifier: 'Only @gmail.com email addresses are accepted' });
        return;
      }
      if (password.length < 8) {
        setFieldErrors({ password: 'Password must be at least 8 characters' });
        return;
      }
      if (password !== confirmPassword) {
        setFieldErrors({ confirmPassword: 'Passwords do not match' });
        return;
      }
    }

    setBusy(true);

    if (mode === 'reset') {
      api('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim(), newPassword: password }),
      })
        .then(() => {
          setSuccess('Password reset successfully. You can now sign in with your new password.');
          setMode('login');
          setPassword('');
          setConfirmPassword('');
        })
        .catch((err: ApiError) => {
          setError(err.message);
          if (err.fields) setFieldErrors(err.fields);
        })
        .finally(() => setBusy(false));
      return;
    }

    const endpoint = mode === 'login' ? '/auth/login' : '/auth/signup';
    const payload =
      mode === 'login'
        ? { identifier: identifier.trim(), password }
        : { name: name.trim(), username: username.trim(), email: email.trim(), password };

    api<{ data: User }>(endpoint, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
      .then((res) => onDone(res.data))
      .catch((err: ApiError) => {
        setError(err.message);
        if (err.fields) setFieldErrors(err.fields);
      })
      .finally(() => setBusy(false));
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-badge" aria-hidden="true">RTO</div>
          <div>
            <h1 className="login-title">RTO Work CRM</h1>
            <p className="login-subtitle">Vehicle Finance &amp; Compliance Desk</p>
          </div>
        </div>

        {mode !== 'reset' ? (
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => switchMode('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`auth-tab ${mode === 'signup' ? 'active' : ''}`}
              onClick={() => switchMode('signup')}
            >
              Sign up
            </button>
          </div>
        ) : (
          <div className="reset-header">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => switchMode('login')}>
              ← Back to Sign in
            </button>
            <h2 className="reset-title">Reset Password</h2>
          </div>
        )}

        <form className="login-form" onSubmit={handleSubmit}>
          {success && (
            <div className="alert-success" role="status">
              <span>{success}</span>
            </div>
          )}

          {error && (
            <div className="alert-error" role="alert">
              <span>{error}</span>
            </div>
          )}

          {mode === 'signup' && (
            <>
              <label className="field">
                <span className="field-label">Full name</span>
                <input
                  className={`input ${fieldErrors.name ? 'input-error' : ''}`}
                  type="text"
                  placeholder="e.g. Rahul Sharma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoFocus
                  autoComplete="name"
                />
                {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
              </label>

              <label className="field">
                <span className="field-label">Username</span>
                <input
                  className={`input ${fieldErrors.username || usernameStatus === 'taken' ? 'input-error' : ''}`}
                  type="text"
                  placeholder="e.g. rahul"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  minLength={3}
                  autoComplete="username"
                />
                {usernameStatus === 'taken' && (
                  <span className="field-error">This username is already taken, please try another</span>
                )}
                {usernameStatus === 'available' && !fieldErrors.username && (
                  <span className="field-ok">Username is available</span>
                )}
                {fieldErrors.username && <span className="field-error">{fieldErrors.username}</span>}
              </label>

              <label className="field">
                <span className="field-label">Gmail address (@gmail.com only)</span>
                <input
                  className={`input ${fieldErrors.email ? 'input-error' : ''}`}
                  type="email"
                  placeholder="name@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
                {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
              </label>
            </>
          )}

          {(mode === 'login' || mode === 'reset') && (
            <label className="field">
              <span className="field-label">Username or @gmail.com email</span>
              <input
                className={`input ${fieldErrors.identifier ? 'input-error' : ''}`}
                type="text"
                placeholder="e.g. rahul or rahul.sharma@gmail.com"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                autoFocus
                autoComplete="username"
              />
              {fieldErrors.identifier && <span className="field-error">{fieldErrors.identifier}</span>}
            </label>
          )}

          <label className="field">
            <span className="field-label">{mode === 'reset' ? 'New password' : 'Password'}</span>
            <div className="password-wrap">
              <input
                className={`input ${fieldErrors.password ? 'input-error' : ''}`}
                type={showPassword ? 'text' : 'password'}
                placeholder={mode === 'login' ? 'Enter your password' : 'At least 8 characters'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === 'login' ? 1 : 8}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {(mode === 'signup' || mode === 'reset') && <PasswordStrength password={password} />}
            {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
          </label>

          {(mode === 'signup' || mode === 'reset') && (
            <label className="field">
              <span className="field-label">Confirm password</span>
              <input
                className={`input ${fieldErrors.confirmPassword ? 'input-error' : ''}`}
                type={showPassword ? 'text' : 'password'}
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
              {fieldErrors.confirmPassword && (
                <span className="field-error">{fieldErrors.confirmPassword}</span>
              )}
            </label>
          )}

          {mode === 'login' && (
            <div className="auth-row-right">
              <button type="button" className="auth-link" onClick={() => switchMode('reset')}>
                Forgot / Reset password?
              </button>
            </div>
          )}

          <button type="submit" className="btn btn-primary login-submit" disabled={busy}>
            {busy
              ? mode === 'login'
                ? 'Signing in…'
                : mode === 'signup'
                  ? 'Creating account…'
                  : 'Resetting password…'
              : mode === 'login'
                ? 'Sign in'
                : mode === 'signup'
                  ? 'Create Staff account'
                  : 'Reset password'}
          </button>
        </form>

        <p className="login-footer">
          {mode === 'login'
            ? 'Sessions stay active for up to 10 hours before automatic sign-out.'
            : mode === 'signup'
              ? 'Only @gmail.com emails are accepted. New accounts receive Staff CRUD access.'
              : 'Enter your username or @gmail.com email to set a new password.'}
        </p>
      </div>
    </div>
  );
}
