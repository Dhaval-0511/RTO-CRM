import { useEffect, useState } from 'react';
import { api, ReportRange, TddReport, UserActivityReport } from '../api';

const RANGES: [ReportRange, string][] = [
  ['daily', 'Daily (Today)'],
  ['week', 'Last 7 Days'],
  ['month', 'Last 30 Days'],
  ['90d', 'Last 90 Days'],
  ['all', 'All Time'],
];

const RADIUS = 74;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const USER_COLORS = ['#0f766e', '#2563eb', '#d97706', '#7c3aed', '#db2777', '#059669'];

export function ReportPage({ isAdmin = false }: { isAdmin?: boolean }) {
  const [range, setRange] = useState<ReportRange>('month');
  const [report, setReport] = useState<TddReport | null>(null);
  const [userStats, setUserStats] = useState<UserActivityReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError('');

    const reqs: [Promise<{ data: TddReport }>, Promise<{ data: UserActivityReport[] }> | null] = [
      api<{ data: TddReport }>(`/reports/tdd?range=${range}`, { signal: ctrl.signal }),
      isAdmin ? api<{ data: UserActivityReport[] }>(`/reports/users?range=${range}`, { signal: ctrl.signal }) : null,
    ];

    Promise.all([reqs[0], reqs[1] ?? Promise.resolve({ data: [] as UserActivityReport[] })])
      .then(([tddRes, usersRes]) => {
        setReport(tddRes.data);
        setUserStats(usersRes.data);
      })
      .catch((err: Error) => {
        if (err.name !== 'AbortError') setError(err.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });

    return () => ctrl.abort();
  }, [range, isAdmin]);

  const okRatio = report && report.total > 0 ? report.okCount / report.total : 0;
  const okDash = okRatio * CIRCUMFERENCE;
  const pendingDash = CIRCUMFERENCE - okDash;

  const maxUserTotal = Math.max(1, ...userStats.map((u) => u.totalActions));
  const totalUserActions = userStats.reduce((sum, u) => sum + u.totalActions, 0);

  let cumulativeDash = 0;
  const userSegments = userStats
    .filter((u) => u.totalActions > 0)
    .map((u, idx) => {
      const dash = totalUserActions > 0 ? (u.totalActions / totalUserActions) * CIRCUMFERENCE : 0;
      const offset = -cumulativeDash;
      cumulativeDash += dash;
      return {
        ...u,
        dash,
        offset,
        color: USER_COLORS[idx % USER_COLORS.length],
        percent: totalUserActions > 0 ? Math.round((u.totalActions / totalUserActions) * 100) : 0,
      };
    });

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{isAdmin ? 'Admin Analytics & TDD Report' : 'TDD Compliance Report'}</h1>
          <p className="page-subtitle">
            {isAdmin
              ? 'Monitor TDD completion and user-wise activity across your selected timeframe.'
              : 'Monitor completed (OK) and pending TDD entries across your selected timeframe.'}
          </p>
        </div>

        <div className="report-filter-pills" role="tablist" aria-label="Report timeframe">
          {RANGES.map(([val, label]) => (
            <button
              key={val}
              type="button"
              role="tab"
              aria-selected={range === val}
              className={`report-pill-btn ${range === val ? 'active' : ''}`}
              onClick={() => setRange(val)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="empty-state">
          <p className="empty-title error-title">Could not load report</p>
          <p className="empty-desc">{error}</p>
        </div>
      ) : loading || !report ? (
        <div className="report-grid">
          <div className="report-card report-skeleton">
            <div className="skeleton-bar" />
            <div className="skeleton-bar skeleton-short" />
          </div>
        </div>
      ) : (
        <div className="report-sections">
          <div className="report-grid">
            <section className="report-card report-chart-card">
              <div className="report-card-header">
                <h2 className="master-card-title">TDD Status Distribution</h2>
                <span className="count-badge">{report.total} total</span>
              </div>

              <div className="donut-layout">
                <div className="donut-wrap">
                  <svg className="donut-svg" viewBox="0 0 180 180" aria-label="TDD completion circular chart">
                    <circle className="donut-track" cx="90" cy="90" r={RADIUS} />
                    {report.total > 0 && (
                      <>
                        <circle
                          className="donut-segment-pending"
                          cx="90"
                          cy="90"
                          r={RADIUS}
                          strokeDasharray={`${pendingDash} ${CIRCUMFERENCE}`}
                          strokeDashoffset={-okDash}
                        />
                        <circle
                          className="donut-segment-ok"
                          cx="90"
                          cy="90"
                          r={RADIUS}
                          strokeDasharray={`${okDash} ${CIRCUMFERENCE}`}
                          strokeDashoffset={0}
                        />
                      </>
                    )}
                  </svg>
                  <div className="donut-center">
                    <span className="donut-percent mono">{report.okPercent}%</span>
                    <span className="donut-caption">TDD OK</span>
                  </div>
                </div>

                <div className="donut-legend">
                  <div className="legend-item">
                    <span className="legend-dot legend-dot-ok" />
                    <div>
                      <div className="legend-title">Completed (TDD OK)</div>
                      <div className="legend-sub mono">
                        {report.okCount} entries ({report.okPercent}%)
                      </div>
                    </div>
                  </div>

                  <div className="legend-item">
                    <span className="legend-dot legend-dot-pending" />
                    <div>
                      <div className="legend-title">Pending (TDD Pending)</div>
                      <div className="legend-sub mono">
                        {report.pendingCount} entries ({report.pendingPercent}%)
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="report-kpis">
              <div className="kpi-card">
                <span className="kpi-label">Total Cases in Period</span>
                <span className="kpi-value mono">{report.total}</span>
                <span className="kpi-hint">{RANGES.find(([v]) => v === report.range)?.[1]}</span>
              </div>

              <div className="kpi-card kpi-card-ok">
                <span className="kpi-label">Completed (TDD OK)</span>
                <span className="kpi-value mono">{report.okCount}</span>
                <span className="kpi-hint">{report.okPercent}% of total cases</span>
              </div>

              <div className="kpi-card kpi-card-pending">
                <span className="kpi-label">Pending (TDD Pending)</span>
                <span className="kpi-value mono">{report.pendingCount}</span>
                <span className="kpi-hint">{report.pendingPercent}% awaiting completion</span>
              </div>
            </section>
          </div>

          {isAdmin && (
            <div className="report-grid">
              <section className="report-card">
                <div className="report-card-header">
                  <h2 className="master-card-title">User-wise Activity Bar Graph</h2>
                  <span className="count-badge">{totalUserActions} actions</span>
                </div>

                {userStats.length === 0 ? (
                  <div className="master-empty">No user activity recorded yet.</div>
                ) : (
                  <div className="bar-chart-list">
                    <div className="bar-legend-row">
                      <span className="bar-legend-item"><i className="bar-swatch bar-swatch-create" /> Created</span>
                      <span className="bar-legend-item"><i className="bar-swatch bar-swatch-update" /> Updated</span>
                      <span className="bar-legend-item"><i className="bar-swatch bar-swatch-delete" /> Deleted</span>
                    </div>

                    {userStats.map((u) => {
                      const createPct = (u.createdCount / maxUserTotal) * 100;
                      const updatePct = (u.updatedCount / maxUserTotal) * 100;
                      const deletePct = (u.deletedCount / maxUserTotal) * 100;
                      return (
                        <div className="bar-row" key={u.id}>
                          <div className="bar-row-head">
                            <span className="bar-user-name">
                              {u.name}
                              <span className="muted-text mono"> ({u.username ?? u.role})</span>
                            </span>
                            <span className="mono bar-user-total">{u.totalActions}</span>
                          </div>
                          <div className="bar-track" aria-label={`${u.name}: ${u.totalActions} actions`}>
                            <span className="bar-seg bar-seg-create" style={{ width: `${createPct}%` }} title={`Created: ${u.createdCount}`} />
                            <span className="bar-seg bar-seg-update" style={{ width: `${updatePct}%` }} title={`Updated: ${u.updatedCount}`} />
                            <span className="bar-seg bar-seg-delete" style={{ width: `${deletePct}%` }} title={`Deleted: ${u.deletedCount}`} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="report-card">
                <div className="report-card-header">
                  <h2 className="master-card-title">User-wise Share Chart</h2>
                  <span className="count-badge">{userStats.length} users</span>
                </div>

                <div className="donut-layout">
                  <div className="donut-wrap">
                    <svg className="donut-svg" viewBox="0 0 180 180" aria-label="User activity share circular chart">
                      <circle className="donut-track" cx="90" cy="90" r={RADIUS} />
                      {userSegments.map((seg) => (
                        <circle
                          key={seg.id}
                          className="donut-segment-user"
                          cx="90"
                          cy="90"
                          r={RADIUS}
                          stroke={seg.color}
                          strokeDasharray={`${seg.dash} ${CIRCUMFERENCE}`}
                          strokeDashoffset={seg.offset}
                        />
                      ))}
                    </svg>
                    <div className="donut-center">
                      <span className="donut-percent mono">{totalUserActions}</span>
                      <span className="donut-caption">Actions</span>
                    </div>
                  </div>

                  <div className="donut-legend">
                    {userSegments.length === 0 ? (
                      <span className="muted-text">No actions in this period.</span>
                    ) : (
                      userSegments.map((seg) => (
                        <div className="legend-item" key={seg.id}>
                          <span className="legend-dot" style={{ backgroundColor: seg.color }} />
                          <div>
                            <div className="legend-title">{seg.name}</div>
                            <div className="legend-sub mono">
                              {seg.totalActions} actions ({seg.percent}%) · +{seg.createdCount} / ✎{seg.updatedCount} / ✕{seg.deletedCount}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </>
  );
}
