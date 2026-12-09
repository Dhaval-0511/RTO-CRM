import { FormEvent, useEffect, useState } from 'react';
import { api, Master } from '../api';
import { ConfirmModal } from '../components/ConfirmModal';

type MastersPageProps = {
  isStaff: boolean;
  isAdmin: boolean;
  notify: (message: string, type?: 'info' | 'error') => void;
};

export function MastersPage({ isStaff, isAdmin, notify }: MastersPageProps) {
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Finance Companies, RTO Agents &amp; Dealers</h1>
          <p className="page-subtitle">
            Manage banks, NBFCs, RTO agents, and vehicle dealers available when creating or updating cases.
          </p>
        </div>
        {!isStaff && <span className="monitoring-badge">Admin · Monitoring &amp; Delete</span>}
      </div>

      <div className="masters-split">
        <div className="masters-left">
          <MasterCard
            title="Finance Companies"
            path="/finance-companies"
            pageSize={15}
            hasCity={false}
            isStaff={isStaff}
            isAdmin={isAdmin}
            notify={notify}
          />
        </div>

        <div className="masters-right">
          <MasterCard
            title="RTO Agents"
            path="/rto-agents"
            pageSize={5}
            hasCity={true}
            isStaff={isStaff}
            isAdmin={isAdmin}
            notify={notify}
          />
          <MasterCard
            title="Dealers"
            path="/dealers"
            pageSize={5}
            hasCity={true}
            isStaff={isStaff}
            isAdmin={isAdmin}
            notify={notify}
          />
        </div>
      </div>
    </>
  );
}

function MasterCard({
  title,
  path,
  pageSize,
  hasCity,
  isStaff,
  isAdmin,
  notify,
}: {
  title: string;
  path: string;
  pageSize: number;
  hasCity: boolean;
  isStaff: boolean;
  isAdmin: boolean;
  notify: (message: string, type?: 'info' | 'error') => void;
}) {
  const [rows, setRows] = useState<Master[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: '', phone: '', city: '' });
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<Master | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
      if (search.trim()) params.set('search', search.trim());

      api<{ data: Master[]; meta?: { total: number } }>(`${path}?${params.toString()}`, { signal: ctrl.signal })
        .then((res) => {
          setRows(res.data);
          setTotal(res.meta?.total ?? res.data.length);
          setError('');
        })
        .catch((err: Error) => {
          if (err.name !== 'AbortError') setError(err.message);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, search ? 200 : 0);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [path, page, pageSize, search, tick]);

  const resetForm = () => {
    setEditId(null);
    setDraft({ name: '', phone: '', city: '' });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const body: Record<string, string | null> = {
      name: draft.name.trim(),
      phone: draft.phone.trim() || null,
    };
    if (hasCity) body.city = draft.city.trim() || null;

    api(editId ? `${path}/${editId}` : path, {
      method: editId ? 'PATCH' : 'POST',
      body: JSON.stringify(body),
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

  const confirmDelete = () => {
    if (!deleting) return;
    setDeleteBusy(true);
    api(`${path}/${deleting.id}`, { method: 'DELETE' })
      .then(() => {
        notify(`Deleted ${deleting.name}`);
        setDeleting(null);
        setTick((n) => n + 1);
      })
      .catch((err: Error) => notify(err.message, 'error'))
      .finally(() => setDeleteBusy(false));
  };

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const startIdx = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = Math.min(total, page * pageSize);

  return (
    <section className="master-card">
      <div className="master-card-header">
        <h2 className="master-card-title">{title}</h2>
        <span className="count-badge">{total}</span>
      </div>

      <div className="master-search-bar">
        <div className="search-box master-search-box">
          <span className="search-icon" aria-hidden="true">⌕</span>
          <input
            className="input"
            placeholder={`Search ${title.toLowerCase()}…`}
            aria-label={`Search ${title}`}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {search && (
            <button
              type="button"
              className="search-clear"
              aria-label={`Clear ${title} search`}
              onClick={() => {
                setSearch('');
                setPage(1);
              }}
            >
              ✕
            </button>
          )}
        </div>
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
          {hasCity && (
            <input
              className="input"
              placeholder="City (optional)"
              aria-label={`${title} city`}
              value={draft.city}
              onChange={(e) => setDraft({ ...draft, city: e.target.value })}
            />
          )}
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
        <div className="alert-error master-error" role="alert">
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="master-skeleton">
          <div className="skeleton-bar" />
          <div className="skeleton-bar skeleton-short" />
        </div>
      ) : rows.length === 0 ? (
        <div className="master-empty">
          {search ? `No ${title.toLowerCase()} match '${search}'.` : 'Nothing added yet.'}
        </div>
      ) : (
        <div className="table-scroll">
          <table className="data-table data-table-compact">
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                {hasCity && <th>City</th>}
                <th>Status</th>
                {(isStaff || isAdmin) && <th className="col-actions-head">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id}>
                  <td data-label="Name" className="cell-strong">{m.name}</td>
                  <td data-label="Phone" className="mono muted-text">
                    {m.phone ?? '—'}
                  </td>
                  {hasCity && (
                    <td data-label="City" className="muted-text">
                      {m.city ?? '—'}
                    </td>
                  )}
                  <td data-label="Status">
                    <span className={`active-badge ${m.isActive ? 'on' : 'off'}`}>
                      {m.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  {(isStaff || isAdmin) && (
                    <td data-label="Actions">
                      <div className="row-actions">
                        {isStaff && (
                          <>
                            <button
                              className="action-link"
                              onClick={() => {
                                setEditId(m.id);
                                setDraft({ name: m.name, phone: m.phone ?? '', city: m.city ?? '' });
                              }}
                            >
                              Edit
                            </button>
                            <button className="action-link" onClick={() => toggleActive(m)}>
                              {m.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </>
                        )}
                        {isAdmin && (
                          <button className="action-link action-link-danger" onClick={() => setDeleting(m)}>
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="master-pager">
        <span>
          Showing {startIdx}–{endIdx} of {total} · Page {page} of {pages}
        </span>
        <div className="pager-controls">
          <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <button type="button" className="btn btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      </div>

      {deleting && (
        <ConfirmModal
          title={`Delete ${title.slice(0, -1)}`}
          message={`Are you sure you want to delete "${deleting.name}"?`}
          busy={deleteBusy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </section>
  );
}
