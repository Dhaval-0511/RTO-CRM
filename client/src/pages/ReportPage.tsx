import { useEffect, useState } from 'react';
import { api, ReportRange, TddReport } from '../api';

const RANGES: [ReportRange, string][] = [
  ['daily', 'Daily (Today)'],
  ['week', 'Last 7 Days'],
  ['month', 'Last 30 Days'],
  ['90d', 'Last 90 Days'],
  ['all', 'All Time'],
];

const RADIUS = 74;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ReportPage() {
  const [range, setRange] = useState<ReportRange>('month');
  const [report, setReport] = useState<TddReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError('');

    api<{ data: TddReport }>(`/reports/tdd?range=${range}`, { signal: ctrl.signal })
      .then((res) => setReport(res.data))
      .catch((err: Error) => {
        if (err.name !== 'AbortError') setError(err.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });

    return () => ctrl.abort();
  }, [range]);

  const okRatio = report && report.total > 0 ? report.okCount / report.total : 0;
  const okDash = okRatio * CIRCUMFERENCE;
  const pendingDash = CIRCUMFERENCE - okDash;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">TDD Compliance Report</h1>
          <p className="page-subtitle">
            Monitor completed (OK) and pending TDD entries across your selected timeframe.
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
      )}
    </>
  );
}
