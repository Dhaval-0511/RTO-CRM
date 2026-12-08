export type ToastItem = {
  id: number;
  message: string;
  type: 'info' | 'error';
};

export function ToastList({ toasts }: { toasts: ToastItem[] }) {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.type === 'error' ? 'error' : ''}`}>
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
