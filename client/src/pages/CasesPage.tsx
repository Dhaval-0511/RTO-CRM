import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  api,
  camelKey,
  CaseRow,
  createPageCache,
  INSURANCE_TRANSFER_STATUSES,
  INSURANCE_TYPES,
  InsuranceTransferStatus,
  InsuranceType,
  Lookups,
  PddStatus,
  Status,
  STATUSES,
  WORK_ITEMS,
} from '../api';
import { StatusPill } from '../components/StatusPill';

const CaseFormModal = lazy(() => import('./CaseFormModal').then((m) => ({ default: m.CaseFormModal })));
const ConfirmModal = lazy(() => import('../components/ConfirmModal').then((m) => ({ default: m.ConfirmModal })));

const PAGE_SIZE = 10;

type CasesPageProps = {
  isStaff: boolean;
  notify: (message: string, type?: 'info' | 'error') => void;
};

export function CasesPage({ isStaff, notify }: CasesPageProps) {
  const [query, setQuery] = useState('');
  const [field, setField] = useState('');
  const [status, setStatus] = useState('');
  const [pddFilter, setPddFilter] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<CaseRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [editing, setEditing] = useState<CaseRow | 'new' | null>(null);
  const [deleting, setDeleting] = useState<CaseRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [lookups, setLookups] = useState<Lookups>({ financeCompanies: [], rtoAgents: [], dealers: [] });
  const lookupsLoaded = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const cache = useMemo(() => createPageCache<{ data: CaseRow[]; total: number }>(), []);

  useEffect(() => {
    if (!editing || lookupsLoaded.current) return;
    api<{ data: Lookups }>('/lookups')
      .then((res) => {
        setLookups(res.data);
        lookupsLoaded.current = true;
      })
      .catch(() => undefined);
  }, [editing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (e.key === '/' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (query.trim()) params.set('search', query.trim());
    if (field && status) {
      params.set('status_field', field);
      params.set('status', status);
    }
    if (pddFilter) params.set('pdd_status', pddFilter);
    const cacheKey = params.toString();

    const cached = cache.get(cacheKey);
    if (cached) {
      setRows(cached.data);
      setTotal(cached.total);
      setLoading(false);
      setError('');
      return;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError('');
      api<{ data: CaseRow[]; meta: { total: number } }>('/cases?' + cacheKey, { signal: ctrl.signal })
        .then((res) => {
          cache.set(cacheKey, { data: res.data, total: res.meta.total });
          setRows(res.data);
          setTotal(res.meta.total);
        })
        .catch((err: Error) => {
          if (err.name !== 'AbortError') setError(err.message);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, query ? 250 : 0);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, field, status, pddFilter, page, tick, cache]);

  const reload = () => {
    cache.clear();
    setTick((n) => n + 1);
  };

  const handleStatusChange = (id: string, workField: string, nextStatus: Status) => {
    const key = camelKey(workField) + 'Status';
    const prevRows = rows;
    setRows((cur) => cur.map((r) => (r.id === id ? { ...r, [key]: nextStatus } : r)));
    cache.clear();
    api(`/cases/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ field: workField, status: nextStatus }),
    })
      .then(() => notify('Status updated'))
      .catch((err: Error) => {
        setRows(prevRows);
        notify(err.message, 'error');
      });
  };

  const handlePddChange = (id: string, nextPdd: PddStatus) => {
    const prevRows = rows;
    setRows((cur) => cur.map((r) => (r.id === id ? { ...r, pddStatus: nextPdd } : r)));
    cache.clear();
    api(`/cases/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ field: 'pdd', status: nextPdd }),
    })
      .then(() => notify('PDD status updated'))
      .catch((err: Error) => {
        setRows(prevRows);
        notify(err.message, 'error');
      });
  };

  const handleInsuranceChange = (
    id: string,
    insuranceType: InsuranceType,
    insuranceTransferStatus: InsuranceTransferStatus | null,
  ) => {
    const prevRows = rows;
    setRows((cur) =>
      cur.map((r) => (r.id === id ? { ...r, insuranceType, insuranceTransferStatus } : r)),
    );
    cache.clear();
    api(`/cases/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ field: 'insurance', insuranceType, insuranceTransferStatus }),
    })
      .then(() => notify('Insurance updated'))
      .catch((err: Error) => {
        setRows(prevRows);
        notify(err.message, 'error');
      });
  };

  const confirmDelete = () => {
    if (!deleting) return;
    setDeleteBusy(true);
    api(`/cases/${deleting.id}`, { method: 'DELETE' })
      .then(() => {
        notify(`Deleted case ${deleting.carNumber}`);
        setDeleting(null);
        reload();
      })
      .catch((err: Error) => notify(err.message, 'error'))
      .finally(() => setDeleteBusy(false));
  };

  const clearFilters = () => {
    setQuery('');
    setField('');
    setStatus('');
    setPddFilter('');
    setPage(1);
  };

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilter = Boolean(query.trim() || field || status || pddFilter);
  const countLabel =
    field && status
      ? `${WORK_ITEMS.find((w) => w[0] === field)?.[1]} · ${STATUSES.find((s) => s[0] === status)?.[1]}: ${total}`
      : `${total} ${total === 1 ? 'case' : 'cases'}`;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">RTO Cases</h1>
          <p className="page-subtitle">Track vehicle finance NOCs, HP entries, name transfers, PDD, and insurance.</p>
        </div>
        {isStaff ? (
          <button className="btn btn-primary" onClick={() => setEditing('new')}>
            + New case
          </button>
        ) : (
          <span className="monitoring-badge">Monitoring mode (Read-only)</span>
        )}
      </div>

      <div className="toolbar-card">
        <div className="search-box">
          <span className="search-icon" aria-hidden="true">⌕</span>
          <input
            ref={searchRef}
            className="input"
            value={query}
            placeholder="Search customer, car no., bank, agent, or dealer"
            aria-label="Search cases"
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
          {query ? (
            <button
              type="button"
              className="search-clear"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                setPage(1);
              }}
            >
              ✕
            </button>
          ) : (
            <span className="search-kbd" aria-hidden="true">/</span>
          )}
        </div>

        <select
          className="select filter-select"
          aria-label="Filter by work item"
          value={field}
          onChange={(e) => {
            setField(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All work items</option>
          {WORK_ITEMS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>

        <select
          className="select filter-select"
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Any status</option>
          {STATUSES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>

        <select
          className="select filter-select"
          aria-label="Filter by PDD status"
          value={pddFilter}
          onChange={(e) => {
            setPddFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All PDD</option>
          <option value="ok">PDD: OK</option>
          <option value="pending">PDD: Pending</option>
        </select>

        {hasFilter && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
            Reset
          </button>
        )}

        <span className="toolbar-count">{countLabel}</span>
      </div>

      {error ? (
        <div className="empty-state">
          <p className="empty-title error-title">Could not load cases</p>
          <p className="empty-desc">{error}</p>
          <button className="btn" onClick={reload}>Retry</button>
        </div>
      ) : !loading && rows.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">{hasFilter ? 'No matching cases' : 'No cases yet'}</p>
          <p className="empty-desc">
            {hasFilter
              ? 'Try adjusting your search query or clearing the status filters.'
              : 'Create your first RTO case to start tracking work items.'}
          </p>
          {hasFilter ? (
            <button className="btn" onClick={clearFilters}>Clear filters</button>
          ) : isStaff ? (
            <button className="btn btn-primary" onClick={() => setEditing('new')}>+ New case</button>
          ) : null}
        </div>
      ) : (
        <div className="table-card">
          <div className="table-scroll">
            <table className="data-table data-table-compact cases-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Car No.</th>
                  <th>Finance / Bank</th>
                  <th>RTO Agent</th>
                  <th>Dealer</th>
                  {WORK_ITEMS.map(([k, label]) => (
                    <th key={k}>{label}</th>
                  ))}
                  <th>PDD</th>
                  <th>Insurance</th>
                  <th>Updated</th>
                  {isStaff && <th className="col-actions-head">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {loading
                  ? Array.from({ length: 6 }, (_, i) => (
                      <tr key={i}>
                        <td colSpan={15}>
                          <div className="skeleton-bar" />
                        </td>
                      </tr>
                    ))
                  : rows.map((row) => (
                      <tr key={row.id}>
                        <td data-label="Customer">
                          <div className="customer-cell">
                            <span className="customer-name">{row.customerName}</span>
                            {row.customerPhone && <span className="customer-phone mono">{row.customerPhone}</span>}
                          </div>
                        </td>
                        <td data-label="Car No.">
                          <span className="car-badge">{row.carNumber}</span>
                        </td>
                        <td data-label="Finance / Bank">
                          {row.financeName ?? <span className="muted-text">—</span>}
                        </td>
                        <td data-label="RTO Agent">
                          {row.agentName ?? <span className="muted-text">—</span>}
                        </td>
                        <td data-label="Dealer">
                          {row.dealerName ?? <span className="muted-text">—</span>}
                        </td>
                        {WORK_ITEMS.map(([k, label]) => {
                          const s = row[camelKey(k) + 'Status'] as Status;
                          const d = row[camelKey(k) + 'Date'];

                          if (k === 'dealer_roc') {
                            const isYes = s === 'done';
                            return (
                              <td key={k} data-label={label}>
                                <span
                                  className={`status-pill-wrap ${isYes ? 'done' : 'not_applicable'} ${!isStaff ? 'status-pill-readonly' : ''}`}
                                  title={d ? `Date: ${d}` : undefined}
                                >
                                  <span className={`status-dot ${isYes ? 'done' : 'not_applicable'}`} />
                                  {isStaff ? (
                                    <select
                                      className="status-select"
                                      aria-label="Dealer RC"
                                      value={isYes ? 'done' : 'not_applicable'}
                                      onChange={(e) => handleStatusChange(row.id, k, e.target.value as Status)}
                                    >
                                      <option value="done">Yes</option>
                                      <option value="not_applicable">No</option>
                                    </select>
                                  ) : (
                                    <span>{isYes ? 'Yes' : 'No'}</span>
                                  )}
                                </span>
                              </td>
                            );
                          }

                          return (
                            <td key={k} data-label={label}>
                              <StatusPill
                                label={label}
                                value={s}
                                date={d}
                                readOnly={!isStaff}
                                onChange={(next) => handleStatusChange(row.id, k, next)}
                              />
                            </td>
                          );
                        })}

                        <td data-label="PDD">
                          <span
                            className={`status-pill-wrap ${row.pddStatus === 'ok' ? 'done' : 'pending'} ${!isStaff ? 'status-pill-readonly' : ''}`}
                            title={row.pddDate ? `Date: ${row.pddDate}` : undefined}
                          >
                            <span className={`status-dot ${row.pddStatus === 'ok' ? 'done' : 'pending'}`} />
                            {isStaff ? (
                              <select
                                className="status-select"
                                aria-label="PDD status"
                                value={row.pddStatus}
                                onChange={(e) => handlePddChange(row.id, e.target.value as PddStatus)}
                              >
                                <option value="ok">OK</option>
                                <option value="pending">Pending</option>
                              </select>
                            ) : (
                              <span>{row.pddStatus === 'ok' ? 'OK' : 'Pending'}</span>
                            )}
                          </span>
                        </td>

                        <td data-label="Insurance">
                          <div className="ins-cell">
                            {isStaff ? (
                              <>
                                <select
                                  className={`ins-select ins-type-${row.insuranceType}`}
                                  aria-label="Insurance type"
                                  value={row.insuranceType}
                                  onChange={(e) => {
                                    const nextType = e.target.value as InsuranceType;
                                    handleInsuranceChange(
                                      row.id,
                                      nextType,
                                      nextType === 'transfer' ? (row.insuranceTransferStatus ?? 'pending') : null,
                                    );
                                  }}
                                >
                                  {INSURANCE_TYPES.map(([v, text]) => (
                                    <option key={v} value={v}>
                                      {text}
                                    </option>
                                  ))}
                                </select>
                                {row.insuranceType === 'transfer' && (
                                  <select
                                    className={`ins-sub-select ${row.insuranceTransferStatus ?? 'pending'}`}
                                    aria-label="Insurance transfer status"
                                    value={row.insuranceTransferStatus ?? 'pending'}
                                    onChange={(e) =>
                                      handleInsuranceChange(
                                        row.id,
                                        'transfer',
                                        e.target.value as InsuranceTransferStatus,
                                      )
                                    }
                                  >
                                    {INSURANCE_TRANSFER_STATUSES.map(([v, text]) => (
                                      <option key={v} value={v}>
                                        {text}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </>
                            ) : (
                              <span className="ins-readonly-badge">
                                {INSURANCE_TYPES.find(([v]) => v === row.insuranceType)?.[1] ?? row.insuranceType}
                                {row.insuranceType === 'transfer' && row.insuranceTransferStatus
                                  ? ` · ${INSURANCE_TRANSFER_STATUSES.find(([v]) => v === row.insuranceTransferStatus)?.[1]}`
                                  : ''}
                              </span>
                            )}
                          </div>
                        </td>

                        <td data-label="Updated" className="muted-text mono cell-date">
                          {new Date(row.updatedAt).toLocaleDateString('en-IN')}
                        </td>

                        {isStaff && (
                          <td data-label="Actions">
                            <div className="row-actions">
                              <button className="action-link" onClick={() => setEditing(row)}>
                                Edit
                              </button>
                              <button className="action-link action-link-danger" onClick={() => setDeleting(row)}>
                                Delete
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="pager">
        <span>
          Showing {total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(total, page * PAGE_SIZE)} of {total} · Page {page} of {pages}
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

      {editing && (
        <Suspense fallback={null}>
          <CaseFormModal
            row={editing === 'new' ? null : editing}
            lookups={lookups}
            onClose={() => setEditing(null)}
            onSaved={(isEdit) => {
              setEditing(null);
              notify(isEdit ? 'Case updated' : 'Case created');
              reload();
            }}
          />
        </Suspense>
      )}

      {deleting && (
        <Suspense fallback={null}>
          <ConfirmModal
            title="Delete case"
            message={`Are you sure you want to delete case ${deleting.carNumber} (${deleting.customerName})?`}
            busy={deleteBusy}
            onConfirm={confirmDelete}
            onCancel={() => setDeleting(null)}
          />
        </Suspense>
      )}
    </>
  );
}
