import { FormEvent, useState } from 'react';
import { api, ApiError, camelKey, CaseRow, Lookups, Master, STATUSES, WORK_ITEMS } from '../api';

type CaseFormModalProps = {
  row: CaseRow | null;
  lookups: Lookups;
  onClose: () => void;
  onSaved: (isEdit: boolean) => void;
};

export function CaseFormModal({ row, lookups, onClose, onSaved }: CaseFormModalProps) {
  const init: Record<string, string> = {
    customerName: row?.customerName ?? '',
    customerPhone: row?.customerPhone ?? '',
    carNumber: row?.carNumber ?? '',
    financeCompanyId: row?.financeCompanyId ?? '',
    rtoAgentId: row?.rtoAgentId ?? '',
    notes: row?.notes ?? '',
  };
  WORK_ITEMS.forEach(([k]) => {
    init[camelKey(k) + 'Status'] = row?.[camelKey(k) + 'Status'] ?? 'pending';
    init[camelKey(k) + 'Date'] = row?.[camelKey(k) + 'Date'] ?? '';
  });

  const [form, setForm] = useState(init);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const setField = (key: string) => (e: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFieldErrors({});

    const body: Record<string, unknown> = {
      customerName: form.customerName,
      customerPhone: form.customerPhone || null,
      carNumber: form.carNumber,
      financeCompanyId: form.financeCompanyId ? Number(form.financeCompanyId) : null,
      rtoAgentId: form.rtoAgentId ? Number(form.rtoAgentId) : null,
      notes: form.notes || null,
    };
    WORK_ITEMS.forEach(([k]) => {
      body[camelKey(k) + 'Status'] = form[camelKey(k) + 'Status'];
      body[camelKey(k) + 'Date'] = form[camelKey(k) + 'Date'] || null;
    });

    api(row ? `/cases/${row.id}` : '/cases', {
      method: row ? 'PATCH' : 'POST',
      body: JSON.stringify(body),
    })
      .then(() => onSaved(Boolean(row)))
      .catch((err: ApiError) => {
        setError(err.message);
        setFieldErrors(err.fields ?? {});
        setBusy(false);
      });
  };

  const renderOptions = (list: Master[]) =>
    list.map((m) => (
      <option key={m.id} value={m.id}>
        {m.name}
      </option>
    ));

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <form className="modal-card" onSubmit={handleSave} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{row ? `Edit Case — ${row.carNumber}` : 'New RTO Case'}</h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div className="alert-error" role="alert">
              <span>{error}</span>
            </div>
          )}

          <div>
            <h3 className="form-section-title">Customer &amp; Vehicle Details</h3>
            <div className="form-grid">
              <label className="field">
                <span className="field-label">Customer name *</span>
                <input
                  className={`input ${fieldErrors.customerName ? 'input-error' : ''}`}
                  value={form.customerName}
                  onChange={setField('customerName')}
                  placeholder="e.g. Rajesh Patel"
                  required
                  autoFocus
                />
                {fieldErrors.customerName && <span className="field-error">{fieldErrors.customerName}</span>}
              </label>

              <label className="field">
                <span className="field-label">Phone number</span>
                <input
                  className="input"
                  value={form.customerPhone}
                  onChange={setField('customerPhone')}
                  placeholder="e.g. 9876543210"
                />
              </label>

              <label className="field">
                <span className="field-label">Car number *</span>
                <input
                  className={`input mono ${fieldErrors.carNumber ? 'input-error' : ''}`}
                  value={form.carNumber}
                  onChange={setField('carNumber')}
                  placeholder="e.g. GJ01AB1234"
                  required
                />
                {fieldErrors.carNumber && <span className="field-error">{fieldErrors.carNumber}</span>}
              </label>

              <label className="field">
                <span className="field-label">Finance / Bank</span>
                <select className="select" value={form.financeCompanyId} onChange={setField('financeCompanyId')}>
                  <option value="">None</option>
                  {renderOptions(lookups.financeCompanies)}
                </select>
              </label>

              <label className="field">
                <span className="field-label">RTO Agent</span>
                <select className="select" value={form.rtoAgentId} onChange={setField('rtoAgentId')}>
                  <option value="">None</option>
                  {renderOptions(lookups.rtoAgents)}
                </select>
              </label>
            </div>
          </div>

          <div>
            <h3 className="form-section-title">Work Items &amp; Dates</h3>
            <div className="work-grid">
              {WORK_ITEMS.map(([k, label]) => (
                <div className="work-item-card" key={k}>
                  <span className="work-item-name">{label}</span>
                  <div className="work-item-controls">
                    <select
                      className="select"
                      aria-label={`${label} status`}
                      value={form[camelKey(k) + 'Status']}
                      onChange={setField(camelKey(k) + 'Status')}
                    >
                      {STATUSES.map(([v, text]) => (
                        <option key={v} value={v}>
                          {text}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      className="input mono"
                      aria-label={`${label} date`}
                      value={form[camelKey(k) + 'Date']}
                      onChange={setField(camelKey(k) + 'Date')}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="field">
              <span className="form-section-title" style={{ marginBottom: 4 }}>Notes</span>
              <textarea
                className="textarea"
                rows={3}
                value={form.notes}
                onChange={setField('notes')}
                placeholder="Any remarks, pending documents, or follow-up notes…"
              />
            </label>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : row ? 'Save changes' : 'Create case'}
          </button>
        </div>
      </form>
    </div>
  );
}
