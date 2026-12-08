import { FormEvent, useEffect, useState } from 'react';
import { api, Master } from '../api';

type MastersPageProps = {
  isStaff: boolean;
  notify: (message: string, type?: 'info' | 'error') => void;
};

export function MastersPage({ isStaff, notify }: MastersPageProps) {
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Finance Companies &amp; RTO Agents</h1>
          <p className="page-subtitle">
            Manage banks, NBFCs, and RTO agents available when creating or updating cases.
          </p>
        </div>
        {!isStaff && <span className="monitoring-badge">Monitoring mode (Read-only)</span>}
      </div>

      <div className="masters-grid">
        <MasterCard title="Finance Companies" path="/finance-companies" isStaff={isStaff} notify={notify} />
        <MasterCard title="RTO Agents" path="/rto-agents" isStaff={isStaff} notify={notify} />
      </div>
    </>
  );
}

function MasterCard({
  title,
  path,
  isStaff,
  notify,
}: {
  title: string;
  path: string;
  isStaff: boolean;
  notify: (message: string, type?: 'info' | 'error') => void;
}) {
  const [rows, setRows] = useState<Master[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: '', phone: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLoading(true);
    api<{ data: Master[] }>(path)
      .then((res) => {
        setRows(res.data);
        setError('');
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [path, tick]);

  const resetForm = () => {
    setEditId(null);
    setDraft({ name: '', phone: '' });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    api(editId ? `${path}/${editId}` : path, {
      method: editId ? 'PATCH' : 'POST',
      body: JSON.stringify({ name: draft.name, phone: draft.phone || null }),
    })
      .then(() => {
        notify(editId ? 'Updated entry' : 'Added entry');
        resetForm();
        setTick((n) => n + 1);
      })
      .catch((err: Error) => notify(err.message, 'error'))
      .finally(() => setBusy(false));
  };

  const toggleActive = (m: Master) => {
    api(`${path}/${m.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !m.isActive }),
    })
      .then(() => {
        notify(`${m.name} ${m.isActive ? 'deactivated' : 'activated'}`);
        setTick((n) => n + 1);
      })
      .catch((err: Error) => notify(err.message, 'error'));
  };

  return (
    <section className="master-card">
      <div className="master-card-header">
        <h2 className="master-card-title">{title}</h2>
        <span className="count-badge">{rows.length}</span>
      </div>

      {isStaff && (
        <form className="master-form" onSubmit={handleSubmit}>
          <input
            className="input"
            placeholder="Name *"
            aria-label={`${title} name`}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            required
          />
          <input
            className="input"
            placeholder="Phone (optional)"
            aria-label={`${title} phone`}
            value={draft.phone}
            onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            {editId ? 'Save' : 'Add'}
          </button>
          {editId && (
            <button type="button" className="btn btn-sm" onClick={resetForm}>
              Cancel
            </button>
          )}
        </form>
      )}

      {error && (
        <div className="alert-error" style={{ margin: 14 }} role="alert">
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div style={{ padding: 18 }}>
          <div className="skeleton-bar" style={{ marginBottom: 10 }} />
          <div className="skeleton-bar" style={{ width: '75%' }} />
        </div>
      ) : rows.length === 0 ? (
        <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
          Nothing added yet.
        </div>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Status</th>
                {isStaff && <th style={{ textAlign: 'right' }}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id}>
                  <td data-label="Name" style={{ fontWeight: 500 }}>{m.name}</td>
                  <td data-label="Phone" className="mono muted-text">
                    {m.phone ?? '—'}
                  </td>
                  <td data-label="Status">
                    <span className={`active-badge ${m.isActive ? 'on' : 'off'}`}>
                      {m.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  {isStaff && (
                    <td data-label="Actions">
                      <div className="row-actions">
                        <button
                          className="action-link"
                          onClick={() => {
                            setEditId(m.id);
                            setDraft({ name: m.name, phone: m.phone ?? '' });
                          }}
                        >
                          Edit
                        </button>
                        <button className="action-link" onClick={() => toggleActive(m)}>
                          {m.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
