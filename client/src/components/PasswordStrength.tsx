export function getPasswordStrength(password: string): { score: number; label: string; level: string } {
  if (!password) return { score: 0, label: '', level: '' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^a-zA-Z0-9]/.test(password)) score += 1;

  if (password.length < 8) return { score: 1, label: 'Weak (min 8 chars)', level: 'weak' };
  if (score <= 1) return { score: 1, label: 'Weak', level: 'weak' };
  if (score === 2) return { score: 2, label: 'Fair', level: 'fair' };
  if (score === 3) return { score: 3, label: 'Good', level: 'good' };
  return { score: 4, label: 'Strong', level: 'strong' };
}

export function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const { score, label, level } = getPasswordStrength(password);

  return (
    <div className="password-strength" aria-live="polite">
      <div className="strength-bars">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={`strength-bar ${n <= score ? level : ''}`} />
        ))}
      </div>
      <span className={`strength-label ${level}`}>{label}</span>
    </div>
  );
}
