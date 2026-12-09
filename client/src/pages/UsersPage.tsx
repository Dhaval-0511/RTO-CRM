import { useEffect, useMemo, useState } from 'react';
import { AdminUser, api, createPageCache } from '../api';

const PAGE_SIZE = 10;

type UsersPageProps = {
  currentUserId: string;
  notify: (message: string, type?: 'info' | 'error') => void;
};

export function UsersPage({ currentUserId, notify }: UsersPageProps) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const cache = useMemo(() => createPageCache<{ data: AdminUser[]; total: number }>(), []);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (search.trim()) params.set('search', search.trim());
    const key = params.toString();

    const cached = cache.get(key);
    if (cached) {
      setUsers(cached.data);
      setTotal(cached.total);
      setLoading(false);
      setError('');
      return;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      api<{ data: AdminUser[]; meta?: { total: number } }>(`/users?${key}`, { signal: ctrl.signal })
        .then((res) => {
          const nextTotal = res.meta?.total ?? res.data.length;
          cache.set(key, { data: res.data, total: nextTotal });
          setUsers(res.data);
          setTotal(nextTotal);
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
  }, [page, search, tick, cache]);

  const reload = () => {
    cache.clear();
    setTick((n) => n + 1);
  };

  const toggleStatus = (u: AdminUser) => {
    setBusyId(u.id);
    api<{ data: AdminUser }>(`/users/${u.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !u.isActive }),
    })
      .then((res) => {
        cache.clear();
        setUsers((prev) => prev.map((item) => (item.id === u.id ? res.data : item)));
        notify(`${u.name} is now ${res.data.isActive ? 'Active' : 'Inactive'}`);
      })
      .catch((err: Error) => notify(err.message, 'error'))
      .finally(() => setBusyId(null));
  };

  const changeRole = (u: AdminUser, nextRole: 'admin' | 'staff') => {
    setBusyId(u.id);
    api<{ data: AdminUser }>(`/users/${u.id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role: nextRole }),
    })
      .then((res) => {
        cache.clear();
        setUsers((prev) => prev.map((item) => (item.id === u.id ? res.data : item)));
        notify(`${u.name} role changed to ${res.data.role.toUpperCase()}`);
      })
      .catch((err: Error) => notify(err.message, 'error'))
      .finally(() => setBusyId(null));
  };

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const startIdx = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(total, page * PAGE_SIZE);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">User Management</h1>
          <p className="page-subtitle">View all staff and admin accounts and control active access.</p>
        </div>
        <span className="count-badge">{total} users</span>
      </div>

      <div className="toolbar-card">
        <div className="search-box">
          <span className="search-icon" aria-hidden="true">⌕</span>
          <input
            className="input"
            placeholder="Search by name, username, email, or role…"
            aria-label="Search users"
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
              onClick={() => {
                setSearch('');
                setPage(1);
              }}
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
        </div>
        <span className="toolbar-count">{users.length} shown</span>
      </div>

      {error ? (
        <div className="empty-state">
          <p className="empty-title error-title">Could not load users</p>
          <p className="empty-desc">{error}</p>
          <button className="btn" onClick={reload}>Retry</button>
        </div>
      ) : loading ? (
        <div className="table-card">
          <div className="master-skeleton">
            <div className="skeleton-bar" />
            <div className="skeleton-bar skeleton-short" />
          </div>
        </div>
      ) : users.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">No matching users</p>
          <p className="empty-desc">Try a different search query.</p>
        </div>
      ) : (
        <div className="table-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th className="col-actions-head">Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = String(u.id) === String(currentUserId);
                  return (
                    <tr key={u.id}>
                      <td data-label="Name" className="cell-strong">{u.name}</td>
                      <td data-label="Username" className="mono muted-text">{u.username ?? '—'}</td>
                      <td data-label="Email" className="mono">{u.email}</td>
                      <td data-label="Role">
                        {isSelf ? (
                          <span className="role-badge role-admin">ADMIN</span>
                        ) : (
                          <select
                            className={`role-select ${u.role === 'staff' ? 'role-staff' : 'role-admin'}`}
                            aria-label={`Role for ${u.name}`}
                            value={u.role}
                            disabled={busyId === u.id}
                            onChange={(e) => changeRole(u, e.target.value as 'admin' | 'staff')}
                          >
                            <option value="staff">STAFF</option>
                            <option value="admin">ADMIN</option>
                          </select>
                        )}
                      </td>
                      <td data-label="Status">
                        <span className={`active-badge ${u.isActive ? 'on' : 'off'}`}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td data-label="Joined" className="mono muted-text cell-date">
                        {new Date(u.createdAt).toLocaleDateString('en-IN')}
                      </td>
                      <td data-label="Action">
                        <div className="row-actions">
                          {isSelf ? (
                            <span className="muted-text" style={{ fontSize: 12 }}>Current user</span>
                          ) : (
                            <button
                              type="button"
                              className={`btn btn-sm ${u.isActive ? '' : 'btn-primary'}`}
                              disabled={busyId === u.id}
                              onClick={() => toggleStatus(u)}
                            >
                              {busyId === u.id ? 'Updating…' : u.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="pager">
        <span>
          Showing {startIdx}–{endIdx} of {total} · Page {page} of {pages}
        </span>
        <div className="pager-controls">
          <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <button className="btn btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      </div>
    </>
  );
}
