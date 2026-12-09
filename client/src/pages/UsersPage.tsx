import { useEffect, useState } from 'react';
import { AdminUser, api } from '../api';

type UsersPageProps = {
  currentUserId: string;
  notify: (message: string, type?: 'info' | 'error') => void;
};

export function UsersPage({ currentUserId, notify }: UsersPageProps) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    api<{ data: AdminUser[] }>('/users')
      .then((res) => {
        setUsers(res.data);
        setError('');
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const toggleStatus = (u: AdminUser) => {
    setBusyId(u.id);
    api<{ data: AdminUser }>(`/users/${u.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !u.isActive }),
    })
      .then((res) => {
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
        setUsers((prev) => prev.map((item) => (item.id === u.id ? res.data : item)));
        notify(`${u.name} role changed to ${res.data.role.toUpperCase()}`);
      })
      .catch((err: Error) => notify(err.message, 'error'))
      .finally(() => setBusyId(null));
  };

  const q = search.trim().toLowerCase();
  const filtered = q
    ? users.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          (u.username ?? '').toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.role.toLowerCase().includes(q),
      )
    : users;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">User Management</h1>
          <p className="page-subtitle">View all staff and admin accounts and control active access.</p>
        </div>
        <span className="count-badge">{users.length} users</span>
      </div>

      <div className="toolbar-card">
        <div className="search-box">
          <span className="search-icon" aria-hidden="true">⌕</span>
          <input
            className="input"
            placeholder="Search by name, username, email, or role…"
            aria-label="Search users"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" className="search-clear" onClick={() => setSearch('')} aria-label="Clear search">
              ✕
            </button>
          )}
        </div>
        <span className="toolbar-count">{filtered.length} shown</span>
      </div>

      {error ? (
        <div className="empty-state">
          <p className="empty-title error-title">Could not load users</p>
          <p className="empty-desc">{error}</p>
          <button className="btn" onClick={load}>Retry</button>
        </div>
      ) : loading ? (
        <div className="table-card">
          <div className="master-skeleton">
            <div className="skeleton-bar" />
            <div className="skeleton-bar skeleton-short" />
          </div>
        </div>
      ) : filtered.length === 0 ? (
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
                {filtered.map((u) => {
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
    </>
  );
}
