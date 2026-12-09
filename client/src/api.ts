export type Status = 'pending' | 'in_progress' | 'done' | 'not_applicable';
export type PddStatus = 'ok' | 'pending';
export type InsuranceType = 'old' | 'new' | 'transfer';
export type InsuranceTransferStatus = 'done' | 'pending' | 'hp' | 'na';
export type ReportRange = 'daily' | 'week' | 'month' | '90d' | 'all';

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
  dealerId: string | null;
  financeName: string | null;
  agentName: string | null;
  dealerName: string | null;
  pddStatus: PddStatus;
  pddDate: string | null;
  insuranceType: InsuranceType;
  insuranceTransferStatus: InsuranceTransferStatus | null;
  notes: string | null;
  updatedAt: string;
} & Record<string, string | null>;

export type Master = {
  id: string;
  name: string;
  phone: string | null;
  city?: string | null;
  isActive: boolean;
};

export type Lookups = {
  financeCompanies: Master[];
  rtoAgents: Master[];
  dealers: Master[];
};

export type PddReport = {
  range: ReportRange;
  total: number;
  okCount: number;
  pendingCount: number;
  okPercent: number;
  pendingPercent: number;
};

export function createPageCache<T>(ttlMs = 30_000) {
  const store = new Map<string, { data: T; at: number }>();
  return {
    get(key: string): T | null {
      const hit = store.get(key);
      if (!hit) return null;
      if (Date.now() - hit.at > ttlMs) {
        store.delete(key);
        return null;
      }
      return hit.data;
    },
    set(key: string, data: T): void {
      store.set(key, { data, at: Date.now() });
    },
    clear(): void {
      store.clear();
    },
  };
}

export type AdminUser = {
  id: string;
  name: string;
  username: string | null;
  email: string;
  role: 'admin' | 'staff';
  isActive: boolean;
  createdAt: string;
};

export type UserActivityReport = {
  id: string;
  name: string;
  username: string | null;
  role: 'admin' | 'staff';
  isActive: boolean;
  createdCount: number;
  updatedCount: number;
  deletedCount: number;
  totalActions: number;
};

export const WORK_ITEMS: [string, string][] = [
  ['finance_noc', 'Finance NOC'],
  ['hp_cancel', 'HP Cancel'],
  ['hp_transfer', 'Name Transfer'],
  ['hp_enter', 'HP Enter'],
  ['permit_fitness', 'Permit / Fitness'],
  ['dealer_roc', 'Dealer RC'],
];

export const STATUSES: [Status, string][] = [
  ['pending', 'Pending'],
  ['in_progress', 'In progress'],
  ['done', 'Done'],
  ['not_applicable', 'N/A'],
];

export const INSURANCE_TYPES: [InsuranceType, string][] = [
  ['old', 'Old'],
  ['new', 'New'],
  ['transfer', 'Transfer'],
];

export const INSURANCE_TRANSFER_STATUSES: [InsuranceTransferStatus, string][] = [
  ['done', 'Done'],
  ['pending', 'Pending'],
  ['hp', 'HP'],
  ['na', 'N/A'],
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
    throw new ApiError(json.error?.message ?? `Request failed (${res.status})`, json.error?.fields, res.status);
  }
  return json as T;
}
