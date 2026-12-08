export type Status = 'pending' | 'in_progress' | 'done' | 'not_applicable';

export type User = {
  id: string;
  name: string;
  username: string | null;
  email: string;
  role: 'admin' | 'staff';
  exp?: number;
};

export type CaseRow = {
  id: string;
  customerName: string;
  customerPhone: string | null;
  carNumber: string;
  financeCompanyId: string | null;
  rtoAgentId: string | null;
  financeName: string | null;
  agentName: string | null;
  notes: string | null;
  updatedAt: string;
} & Record<string, string | null>;

export type Master = {
  id: string;
  name: string;
  phone: string | null;
  isActive: boolean;
};

export type Lookups = {
  financeCompanies: Master[];
  rtoAgents: Master[];
};

export const WORK_ITEMS: [string, string][] = [
  ['finance_noc', 'Finance NOC'],
  ['hp_cancel', 'HP Cancel'],
  ['hp_transfer', 'HP Transfer'],
  ['hp_enter', 'HP Enter'],
  ['permit_fitness', 'Permit / Fitness'],
  ['dealer_roc', 'Dealer ROC'],
];

export const STATUSES: [Status, string][] = [
  ['pending', 'Pending'],
  ['in_progress', 'In progress'],
  ['done', 'Done'],
  ['not_applicable', 'N/A'],
];

export const camelKey = (s: string): string =>
  s.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase());

export class ApiError extends Error {
  constructor(message: string, public fields?: Record<string, string>, public status?: number) {
    super(message);
  }
}

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export async function api<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}/api/v1${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) {
      unauthorizedHandler?.();
    }
    throw new ApiError(json.error?.message ?? 'Request failed', json.error?.fields, res.status);
  }
  return json as T;
}
