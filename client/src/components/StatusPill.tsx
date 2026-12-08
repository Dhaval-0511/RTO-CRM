import { STATUSES, Status } from '../api';

type StatusPillProps = {
  label: string;
  value: Status;
  date?: string | null;
  readOnly?: boolean;
  onChange: (next: Status) => void;
};

export function StatusPill({ label, value, date, readOnly = false, onChange }: StatusPillProps) {
  const text = STATUSES.find(([v]) => v === value)?.[1] ?? value;

  if (readOnly) {
    return (
      <span className={`status-pill-wrap ${value} status-pill-readonly`} title={date ? `Date: ${date}` : undefined}>
        <span className={`status-dot ${value}`} />
        <span>{text}</span>
      </span>
    );
  }

  return (
    <span className={`status-pill-wrap ${value}`} title={date ? `Date: ${date}` : undefined}>
      <span className={`status-dot ${value}`} />
      <select
        className="status-select"
        aria-label={`${label} status`}
        value={value}
        onChange={(e) => onChange(e.target.value as Status)}
      >
        {STATUSES.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </span>
  );
}
