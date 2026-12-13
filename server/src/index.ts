import fs from 'fs';
import path from 'path';
import express, { NextFunction, Request, RequestHandler, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z, ZodError } from 'zod';
import type { PoolClient } from 'pg';
import { pool } from './db';

const SECRET = process.env.JWT_SECRET ?? '';
if (SECRET.length < 16) throw new Error('JWT_SECRET must be set (16+ chars)');

const WORK = ['finance_noc', 'hp_cancel', 'hp_transfer', 'hp_enter', 'permit_fitness', 'dealer_roc'] as const;
const STATUS = z.enum(['pending', 'in_progress', 'done', 'not_applicable']);
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const snake = (s: string): string => s.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
const camel = (s: string): string => s.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase());
const camelRow = (o: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [camel(k), v]));
const normCar = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
const h = (fn: (req: Request, res: Response) => Promise<void>): RequestHandler => (req, res, next) => { fn(req, res).catch(next); };
const auth: RequestHandler = (req, res, next) => {
  let decoded: AuthUser & { exp?: number };
  try {
    decoded = jwt.verify(req.cookies.token ?? '', SECRET) as AuthUser & { exp?: number };
  } catch {
    return next(new HttpError(401, 'unauthorized', 'Sign in required'));
  }
  pool.query('SELECT id,name,username,email::text AS email,role,is_active FROM users WHERE id=$1', [decoded.id])
    .then((rs) => {
      const u = rs.rows[0] as (AuthUser & { is_active: boolean }) | undefined;
      if (!u || !u.is_active) return next(new HttpError(401, 'unauthorized', 'Account is inactive or sign in required'));
      res.locals.user = { ...decoded, id: u.id, name: u.name, username: u.username, email: u.email, role: u.role };
      next();
    })
    .catch(next);
};
const staffOnly: RequestHandler = (_q, res, next) =>
  res.locals.user.role === 'staff' ? next() : next(new HttpError(403, 'forbidden', 'Admin is view-only (monitoring)'));
const adminOnly: RequestHandler = (_q, res, next) =>
  res.locals.user.role === 'admin' ? next() : next(new HttpError(403, 'forbidden', 'Admin access required'));

const hits = new Map<string, { n: number; t: number }>();
const loginLimit: RequestHandler = (req, _r, next) => {
  const k = req.ip ?? '', now = Date.now(), e = hits.get(k);
  if (!e || now - e.t > 900_000) { hits.set(k, { n: 1, t: now }); return next(); }
  e.n += 1;
  next(e.n > 10 ? new HttpError(429, 'rate_limited', 'Too many attempts. Try again in 15 minutes.') : undefined);
};

async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try { await c.query('BEGIN'); const v = await fn(c); await c.query('COMMIT'); return v; }
  catch (e) { await c.query('ROLLBACK'); throw e; }
  finally { c.release(); }
}
function logAudit(userId: string, entity: string, id: string | number, action: 'create' | 'update' | 'delete', changes: unknown): void {
  pool.query('INSERT INTO audit_logs(user_id,entity,entity_id,action,changes) VALUES($1,$2,$3,$4,$5)', [userId, entity, id, action, JSON.stringify(changes ?? null)])
    .catch((err) => console.error('audit_error', err));
}
const idOf = (req: Request): number => z.coerce.number().int().positive().parse(req.params.id);
const fields = (o: Record<string, unknown>): [string[], unknown[]] => {
  const e = Object.entries(o).filter(([, v]) => v !== undefined);
  return [e.map(([k]) => snake(k)), e.map(([, v]) => v)];
};

const FROM = `FROM cases c JOIN customers cu ON cu.id=c.customer_id
  LEFT JOIN finance_companies f ON f.id=c.finance_company_id LEFT JOIN rto_agents a ON a.id=c.rto_agent_id
  LEFT JOIN dealers d ON d.id=c.dealer_id`;
const COLS = `c.*, cu.name AS customer_name, cu.phone AS customer_phone, f.name AS finance_name, a.name AS agent_name, d.name AS dealer_name`;

const PDD_STATUS = z.enum(['ok', 'pending']);
const INS_TYPE = z.enum(['old', 'new', 'transfer']);
const INS_TRANSFER = z.enum(['done', 'pending', 'hp', 'na']);

const shape: Record<string, z.ZodType> = {
  customerName: z.string().trim().min(1, 'Enter the customer name'),
  customerPhone: z.string().trim().nullable().optional(),
  carNumber: z.string().transform(normCar).pipe(z.string().regex(/^[A-Z0-9]{4,12}$/, 'Enter a valid car number, e.g. GJ01AB1234')),
  financeCompanyId: z.number().int().nullable().optional(),
  rtoAgentId: z.number().int().nullable().optional(),
  dealerId: z.number().int().nullable().optional(),
  pddStatus: PDD_STATUS.optional(),
  pddDate: DATE.nullable().optional(),
  insuranceType: INS_TYPE.optional(),
  insuranceTransferStatus: INS_TRANSFER.nullable().optional(),
  notes: z.string().nullable().optional(),
};
for (const f of WORK) { shape[camel(f) + 'Status'] = STATUS.optional(); shape[camel(f) + 'Date'] = DATE.nullable().optional(); }
const caseBody = z.object(shape);

const r = express.Router();

const SESSION_MS = 10 * 3600 * 1000;
const GMAIL = z.string().trim().email('Enter a valid email address')
  .refine((e) => e.toLowerCase().endsWith('@gmail.com'), 'Only @gmail.com email addresses are accepted');
const USERNAME = z.string().trim().min(3, 'Username must be at least 3 characters').max(30)
  .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, ., _, -');

type AuthUser = { id: string; role: string; name: string; username: string | null; email: string };

const crossSite = process.env.CROSS_SITE_COOKIES === 'true';
const cookieOpts = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production' || crossSite,
  sameSite: (crossSite ? 'none' : 'lax') as 'none' | 'lax',
};

function issueSession(res: Response, u: AuthUser): number {
  const token = jwt.sign({ id: u.id, role: u.role, name: u.name, username: u.username, email: u.email }, SECRET, { expiresIn: '10h' });
  res.cookie('token', token, { ...cookieOpts, maxAge: SESSION_MS });
  const decoded = jwt.decode(token) as { exp?: number } | null;
  return (decoded?.exp ?? Math.floor(Date.now() / 1000) + 36000) * 1000;
}

r.post('/auth/login', loginLimit, h(async (req, res) => {
  const b = z.object({
    identifier: z.string().trim().min(1, 'Enter your username or @gmail.com email').optional(),
    email: z.string().trim().min(1).optional(),
    password: z.string().min(1),
  }).parse(req.body);
  const idVal = (b.identifier ?? b.email ?? '').trim();
  if (!idVal) throw new HttpError(400, 'validation_failed', 'Enter your username or email');
  if (idVal.includes('@') && !idVal.toLowerCase().endsWith('@gmail.com') && idVal.toLowerCase() !== 'admin@rtocrm.local') {
    throw new HttpError(400, 'invalid_email_domain', 'Only @gmail.com email addresses are accepted');
  }
  const u = (await pool.query(
    'SELECT id,name,username,email::text AS email,role,password_hash FROM users WHERE (email=$1 OR username=$1) AND is_active',
    [idVal],
  )).rows[0];
  if (!u || !(await bcrypt.compare(b.password, u.password_hash))) throw new HttpError(401, 'invalid_credentials', 'Username/email or password is incorrect');
  const exp = issueSession(res, u);
  res.json({ data: { id: u.id, name: u.name, username: u.username, email: u.email, role: u.role, exp } });
}));

r.post('/auth/signup', loginLimit, h(async (req, res) => {
  const b = z.object({
    name: z.string().trim().min(2, 'Enter your full name').max(100),
    username: USERNAME,
    email: GMAIL,
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  }).parse(req.body);
  const hash = await bcrypt.hash(b.password, 12);
  let u: AuthUser;
  try {
    u = (await pool.query(
      `INSERT INTO users(name,username,email,password_hash,role) VALUES($1,$2,$3,$4,'staff') RETURNING id,name,username,email::text AS email,role`,
      [b.name, b.username, b.email, hash],
    )).rows[0];
  } catch (e) {
    const err = e as { code?: string; detail?: string; constraint?: string };
    if (err.code === '23505') {
      const isUser = err.constraint?.includes('username') || err.detail?.includes('(username)');
      throw new HttpError(409, isUser ? 'username_exists' : 'email_exists', isUser ? 'This username is already taken, please try another' : 'An account with this email already exists');
    }
    throw e;
  }
  logAudit(u.id, 'users', u.id, 'create', { username: u.username, email: u.email, role: u.role });
  const exp = issueSession(res, u);
  res.status(201).json({ data: { id: u.id, name: u.name, username: u.username, email: u.email, role: u.role, exp } });
}));

r.post('/auth/reset-password', loginLimit, h(async (req, res) => {
  const b = z.object({
    identifier: z.string().trim().min(1, 'Enter your username or @gmail.com email'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
  }).parse(req.body);
  if (b.identifier.includes('@') && !b.identifier.toLowerCase().endsWith('@gmail.com') && b.identifier.toLowerCase() !== 'admin@rtocrm.local') {
    throw new HttpError(400, 'invalid_email_domain', 'Only @gmail.com email addresses are accepted');
  }
  const u = (await pool.query(
    'SELECT id FROM users WHERE (email=$1 OR username=$1) AND is_active',
    [b.identifier],
  )).rows[0];
  if (!u) throw new HttpError(404, 'not_found', 'No active account found with that username or email');
  const hash = await bcrypt.hash(b.newPassword, 12);
  await pool.query('UPDATE users SET password_hash=$1 WHERE id=$2', [hash, u.id]);
  logAudit(u.id, 'users', u.id, 'update', { passwordReset: true });
  res.json({ data: true });
}));

r.get('/auth/check-username', h(async (req, res) => {
  const username = z.string().trim().min(1).max(50).parse(req.query.username);
  let excludeId: string | null = null;
  try {
    const decoded = jwt.verify(req.cookies?.token ?? '', SECRET) as { id?: string };
    if (decoded?.id) excludeId = String(decoded.id);
  } catch { /* unauthenticated check */ }
  const existing = excludeId
    ? await pool.query('SELECT 1 FROM users WHERE username=$1 AND id<>$2', [username, excludeId])
    : await pool.query('SELECT 1 FROM users WHERE username=$1', [username]);
  res.json({ data: { available: existing.rowCount === 0 } });
}));

r.patch('/auth/profile', auth, h(async (req, res) => {
  const isAdminUser = res.locals.user.role === 'admin';
  const b = z.object({
    name: z.string().trim().min(2, 'Enter your full name').max(100),
    username: USERNAME,
    email: z.string().trim().email('Enter a valid email address'),
  }).parse(req.body);
  if (!b.email.toLowerCase().endsWith('@gmail.com') && !(isAdminUser && b.email.toLowerCase() === 'admin@rtocrm.local')) {
    throw new HttpError(400, 'invalid_email_domain', 'Only @gmail.com email addresses are accepted');
  }
  let u: AuthUser;
  try {
    u = (await pool.query(
      'UPDATE users SET name=$1, username=$2, email=$3 WHERE id=$4 RETURNING id,name,username,email::text AS email,role',
      [b.name, b.username, b.email, res.locals.user.id],
    )).rows[0];
  } catch (e) {
    const err = e as { code?: string; detail?: string; constraint?: string };
    if (err.code === '23505') {
      const isUser = err.constraint?.includes('username') || err.detail?.includes('(username)');
      throw new HttpError(409, isUser ? 'username_exists' : 'email_exists', isUser ? 'This username is already taken, please try another' : 'An account with this email already exists');
    }
    throw e;
  }
  logAudit(u.id, 'users', u.id, 'update', { name: u.name, username: u.username, email: u.email });
  const exp = issueSession(res, u);
  res.json({ data: { id: u.id, name: u.name, username: u.username, email: u.email, role: u.role, exp } });
}));

r.post('/auth/logout', (_q, res) => { res.clearCookie('token', cookieOpts); res.json({ data: true }); });
r.get('/auth/me', auth, (_q, res) => {
  const u = res.locals.user as AuthUser & { exp?: number };
  res.json({ data: { id: u.id, name: u.name, username: u.username ?? null, email: u.email ?? '', role: u.role, exp: (u.exp ?? 0) * 1000 } });
});

r.get('/lookups', auth, h(async (_q, res) => {
  const fin = await pool.query('SELECT id,name FROM finance_companies WHERE is_active ORDER BY name');
  const ag = await pool.query('SELECT id,name,city FROM rto_agents WHERE is_active ORDER BY name');
  const dl = await pool.query('SELECT id,name,city FROM dealers WHERE is_active ORDER BY name');
  res.json({ data: { financeCompanies: fin.rows, rtoAgents: ag.rows, dealers: dl.rows } });
}));

const MASTERS = [
  ['finance-companies', 'finance_companies', false],
  ['rto-agents', 'rto_agents', true],
  ['dealers', 'dealers', true],
] as const;

for (const [p, table, hasCity] of MASTERS) {
  const body = z.object({
    name: z.string().trim().min(1, 'Enter a name'),
    phone: z.string().trim().nullable().optional(),
    city: z.string().trim().nullable().optional(),
  });
  const cols = hasCity ? 'id,name,phone,city,is_active' : 'id,name,phone,is_active';

  r.get('/' + p, auth, h(async (req, res) => {
    const q = z.object({
      search: z.string().trim().optional(),
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    }).parse(req.query);
    const args: unknown[] = [];
    let where = 'TRUE';
    if (q.search) {
      const esc = q.search.replace(/[%_\\]/g, '\\$&');
      const digits = q.search.replace(/[^0-9]/g, '');
      args.push(`%${esc}%`);
      const clauses = hasCity
        ? [`name ILIKE $1`, `COALESCE(phone,'') ILIKE $1`, `COALESCE(city,'') ILIKE $1`]
        : [`name ILIKE $1`, `COALESCE(phone,'') ILIKE $1`];
      if (digits.length > 0) {
        args.push(`%${digits}%`);
        clauses.push(`regexp_replace(COALESCE(phone,''), '[^0-9]', '', 'g') ILIKE $${args.length}`);
      }
      where = `(${clauses.join(' OR ')})`;
    }
    const limit = q.limit ?? (q.page ? 6 : 1000);
    const page = q.page ?? 1;
    const [countRes, rowsRes] = await Promise.all([
      pool.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, args),
      pool.query(
        `SELECT ${cols} FROM ${table} WHERE ${where} ORDER BY name LIMIT $${args.length + 1} OFFSET $${args.length + 2}`,
        [...args, limit, (page - 1) * limit],
      ),
    ]);
    const total = countRes.rows[0].n as number;
    res.json({ data: rowsRes.rows.map(camelRow), meta: { page, limit, total } });
  }));

  r.post('/' + p, auth, staffOnly, h(async (req, res) => {
    const b = body.parse(req.body);
    const row = hasCity
      ? (await pool.query(`INSERT INTO ${table}(name,phone,city) VALUES($1,$2,$3) RETURNING ${cols}`, [b.name, b.phone ?? null, b.city ?? null])).rows[0]
      : (await pool.query(`INSERT INTO ${table}(name,phone) VALUES($1,$2) RETURNING ${cols}`, [b.name, b.phone ?? null])).rows[0];
    logAudit(res.locals.user.id, table, row.id, 'create', b);
    res.status(201).json({ data: camelRow(row) });
  }));

  r.patch('/' + p + '/:id', auth, staffOnly, h(async (req, res) => {
    const b = body.partial().extend({ isActive: z.boolean().optional() }).parse(req.body);
    const row = hasCity
      ? (await pool.query(`UPDATE ${table} SET name=COALESCE($1,name),phone=COALESCE($2,phone),city=COALESCE($3,city),is_active=COALESCE($4,is_active) WHERE id=$5 RETURNING ${cols}`,
          [b.name ?? null, b.phone ?? null, b.city ?? null, b.isActive ?? null, idOf(req)])).rows[0]
      : (await pool.query(`UPDATE ${table} SET name=COALESCE($1,name),phone=COALESCE($2,phone),is_active=COALESCE($3,is_active) WHERE id=$4 RETURNING ${cols}`,
          [b.name ?? null, b.phone ?? null, b.isActive ?? null, idOf(req)])).rows[0];
    if (!row) throw new HttpError(404, 'not_found', 'Not found');
    logAudit(res.locals.user.id, table, row.id, 'update', b);
    res.json({ data: camelRow(row) });
  }));

  r.delete('/' + p + '/:id', auth, adminOnly, h(async (req, res) => {
    const id = idOf(req);
    try {
      const rs = await pool.query(`DELETE FROM ${table} WHERE id=$1 RETURNING id`, [id]);
      if (!rs.rowCount) throw new HttpError(404, 'not_found', 'Not found');
    } catch (e) {
      if ((e as { code?: string }).code === '23503') {
        throw new HttpError(409, 'in_use', 'Cannot delete because it is used in existing cases. Deactivate it instead.');
      }
      throw e;
    }
    logAudit(res.locals.user.id, table, id, 'delete', null);
    res.json({ data: true });
  }));
}

r.get('/cases', auth, h(async (req, res) => {
  const p = z.object({
    search: z.string().trim().optional(), status_field: z.enum(WORK).optional(), status: STATUS.optional(),
    pdd_status: PDD_STATUS.optional(),
    tdd_status: PDD_STATUS.optional(),
    page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(25),
  }).parse(req.query);
  const w = ['c.deleted_at IS NULL'];
  const a: unknown[] = [];
  if (p.search) {
    const esc = (s: string): string => s.replace(/[%_\\]/g, '\\$&');
    a.push(`%${esc(p.search)}%`, `%${esc(normCar(p.search)) || '\u0001'}%`);
    w.push('(cu.name ILIKE $1 OR f.name ILIKE $1 OR a.name ILIKE $1 OR d.name ILIKE $1 OR c.car_number ILIKE $2)');
  }
  if (p.status_field && p.status) { a.push(p.status); w.push(`c.${p.status_field}_status=$${a.length}`); }
  const pddFilter = p.pdd_status ?? p.tdd_status;
  if (pddFilter) { a.push(pddFilter); w.push(`c.pdd_status=$${a.length}`); }
  const where = w.join(' AND ');
  const [countRes, rowsRes] = await Promise.all([
    pool.query(`SELECT count(*)::int AS n ${FROM} WHERE ${where}`, a),
    pool.query(`SELECT ${COLS} ${FROM} WHERE ${where} ORDER BY c.updated_at DESC LIMIT $${a.length + 1} OFFSET $${a.length + 2}`,
      [...a, p.limit, (p.page - 1) * p.limit]),
  ]);
  const total = countRes.rows[0].n as number;
  res.json({ data: rowsRes.rows.map(camelRow), meta: { page: p.page, limit: p.limit, total } });
}));

r.get('/cases/:id', auth, h(async (req, res) => {
  const row = (await pool.query(`SELECT ${COLS} ${FROM} WHERE c.id=$1 AND c.deleted_at IS NULL`, [idOf(req)])).rows[0];
  if (!row) throw new HttpError(404, 'not_found', 'Case not found');
  res.json({ data: camelRow(row) });
}));

r.post('/cases', auth, staffOnly, h(async (req, res) => {
  const { customerName, customerPhone, ...rest } = caseBody.parse(req.body);
  const [cols, vals] = fields(rest);
  const uid: string = res.locals.user.id;
  const id = await tx(async (c) => {
    const cu = await c.query('INSERT INTO customers(name,phone) VALUES($1,$2) RETURNING id', [customerName, customerPhone ?? null]);
    const ins = await c.query(
      `INSERT INTO cases(customer_id,created_by,updated_by${cols.map((x) => ',' + x).join('')}) VALUES($1,$2,$2${vals.map((_v, i) => ',$' + (i + 3)).join('')}) RETURNING id`,
      [cu.rows[0].id, uid, ...vals]);
    return ins.rows[0].id as string;
  });
  logAudit(uid, 'cases', id, 'create', req.body);
  res.status(201).json({ data: { id } });
}));

r.patch('/cases/:id', auth, staffOnly, h(async (req, res) => {
  const id = idOf(req);
  const { customerName, customerPhone, ...rest } = caseBody.partial().parse(req.body);
  const [cols, vals] = fields(rest);
  const uid: string = res.locals.user.id;
  await tx(async (c) => {
    const cur = await c.query('SELECT customer_id FROM cases WHERE id=$1 AND deleted_at IS NULL FOR UPDATE', [id]);
    if (!cur.rowCount) throw new HttpError(404, 'not_found', 'Case not found');
    await c.query('UPDATE customers SET name=COALESCE($1,name),phone=COALESCE($2,phone) WHERE id=$3', [customerName ?? null, customerPhone ?? null, cur.rows[0].customer_id]);
    await c.query(`UPDATE cases SET updated_by=$1${cols.map((x, i) => `,${x}=$${i + 3}`).join('')} WHERE id=$2`, [uid, id, ...vals]);
  });
  logAudit(uid, 'cases', id, 'update', req.body);
  res.json({ data: { id } });
}));

r.patch('/cases/:id/status', auth, staffOnly, h(async (req, res) => {
  const id = idOf(req);
  const b = z.union([
    z.object({ field: z.enum(['pdd', 'tdd']), status: PDD_STATUS, date: DATE.nullable().optional() }),
    z.object({ field: z.literal('insurance'), insuranceType: INS_TYPE, insuranceTransferStatus: INS_TRANSFER.nullable().optional() }),
    z.object({ field: z.enum(WORK), status: STATUS, date: DATE.nullable().optional() }),
  ]).parse(req.body);

  let rs;
  if (b.field === 'pdd' || b.field === 'tdd') {
    rs = await pool.query(
      `UPDATE cases SET pdd_status=$1,
         pdd_date=COALESCE($2::date, CASE WHEN $1='ok' THEN current_date ELSE pdd_date END), updated_by=$3
       WHERE id=$4 AND deleted_at IS NULL RETURNING id`,
      [b.status, b.date ?? null, res.locals.user.id, id],
    );
  } else if (b.field === 'insurance') {
    const sub = b.insuranceType === 'transfer' ? (b.insuranceTransferStatus ?? 'pending') : null;
    rs = await pool.query(
      `UPDATE cases SET insurance_type=$1, insurance_transfer_status=$2, updated_by=$3
       WHERE id=$4 AND deleted_at IS NULL RETURNING id`,
      [b.insuranceType, sub, res.locals.user.id, id],
    );
  } else {
    rs = await pool.query(
      `UPDATE cases SET ${b.field}_status=$1::work_status,
         ${b.field}_date=COALESCE($2::date, CASE WHEN $1::work_status='done' THEN current_date ELSE ${b.field}_date END), updated_by=$3
       WHERE id=$4 AND deleted_at IS NULL RETURNING id`,
      [b.status, b.date ?? null, res.locals.user.id, id],
    );
  }
  if (!rs.rowCount) throw new HttpError(404, 'not_found', 'Case not found');
  logAudit(res.locals.user.id, 'cases', id, 'update', b);
  res.json({ data: { id } });
}));

r.get('/health', (_q, res) => { res.json({ ok: true, version: '2.2' }); });

const pddReportHandler = h(async (req, res) => {
  const range = z.enum(['daily', 'week', 'month', '90d', 'all']).default('month').parse(req.query.range);
  let dateClause = '';
  if (range === 'daily') dateClause = "AND created_at >= date_trunc('day', now())";
  else if (range === 'week') dateClause = "AND created_at >= now() - interval '7 days'";
  else if (range === 'month') dateClause = "AND created_at >= now() - interval '30 days'";
  else if (range === '90d') dateClause = "AND created_at >= now() - interval '90 days'";

  const row = (await pool.query(
    `SELECT
       count(*)::int AS total,
       count(*) FILTER (WHERE pdd_status = 'ok')::int AS ok_count,
       count(*) FILTER (WHERE pdd_status = 'pending')::int AS pending_count
     FROM cases
     WHERE deleted_at IS NULL ${dateClause}`,
  )).rows[0] as { total: number; ok_count: number; pending_count: number };

  const total = row.total;
  const okPercent = total ? Math.round((row.ok_count / total) * 100) : 0;
  const pendingPercent = total ? 100 - okPercent : 0;
  res.json({
    data: {
      range,
      total,
      okCount: row.ok_count,
      pendingCount: row.pending_count,
      okPercent,
      pendingPercent,
    },
  });
});

r.get('/reports/pdd', auth, pddReportHandler);
r.get('/reports/tdd', auth, pddReportHandler);

r.get('/users', auth, adminOnly, h(async (req, res) => {
  const q = z.object({
    search: z.string().trim().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  }).parse(req.query);
  const args: unknown[] = [];
  let where = 'TRUE';
  if (q.search) {
    const esc = q.search.replace(/[%_\\]/g, '\\$&');
    args.push(`%${esc}%`);
    where = `(name ILIKE $1 OR COALESCE(username,'') ILIKE $1 OR email::text ILIKE $1 OR role::text ILIKE $1)`;
  }
  const [countRes, rowsRes] = await Promise.all([
    pool.query(`SELECT count(*)::int AS n FROM users WHERE ${where}`, args),
    pool.query(
      `SELECT id, name, username, email::text AS email, role, is_active, created_at
       FROM users
       WHERE ${where}
       ORDER BY created_at DESC
       LIMIT $${args.length + 1} OFFSET $${args.length + 2}`,
      [...args, q.limit, (q.page - 1) * q.limit],
    ),
  ]);
  const total = countRes.rows[0].n as number;
  res.json({ data: rowsRes.rows.map(camelRow), meta: { page: q.page, limit: q.limit, total } });
}));

r.patch('/users/:id/status', auth, adminOnly, h(async (req, res) => {
  const id = idOf(req);
  if (String(id) === String(res.locals.user.id)) {
    throw new HttpError(400, 'cannot_modify_self', 'You cannot deactivate your own admin account');
  }
  const b = z.object({ isActive: z.boolean() }).parse(req.body);
  const row = (await pool.query(
    `UPDATE users SET is_active=$1 WHERE id=$2 RETURNING id, name, username, email::text AS email, role, is_active, created_at`,
    [b.isActive, id],
  )).rows[0];
  if (!row) throw new HttpError(404, 'not_found', 'User not found');
  logAudit(res.locals.user.id, 'users', id, 'update', { isActive: b.isActive });
  res.json({ data: camelRow(row) });
}));

r.patch('/users/:id/role', auth, adminOnly, h(async (req, res) => {
  const id = idOf(req);
  if (String(id) === String(res.locals.user.id)) {
    throw new HttpError(400, 'cannot_modify_self', 'You cannot change your own admin role');
  }
  const b = z.object({ role: z.enum(['admin', 'staff']) }).parse(req.body);
  const row = (await pool.query(
    `UPDATE users SET role=$1::user_role WHERE id=$2 RETURNING id, name, username, email::text AS email, role, is_active, created_at`,
    [b.role, id],
  )).rows[0];
  if (!row) throw new HttpError(404, 'not_found', 'User not found');
  logAudit(res.locals.user.id, 'users', id, 'update', { role: b.role });
  res.json({ data: camelRow(row) });
}));

r.get('/reports/users', auth, adminOnly, h(async (req, res) => {
  const range = z.enum(['daily', 'week', 'month', '90d', 'all']).default('month').parse(req.query.range);
  let dateClause = '';
  if (range === 'daily') dateClause = "AND a.created_at >= date_trunc('day', now())";
  else if (range === 'week') dateClause = "AND a.created_at >= now() - interval '7 days'";
  else if (range === 'month') dateClause = "AND a.created_at >= now() - interval '30 days'";
  else if (range === '90d') dateClause = "AND a.created_at >= now() - interval '90 days'";

  const rows = (await pool.query(
    `SELECT
       u.id,
       u.name,
       u.username,
       u.role,
       u.is_active,
       count(a.id) FILTER (WHERE a.action = 'create')::int AS created_count,
       count(a.id) FILTER (WHERE a.action = 'update')::int AS updated_count,
       count(a.id) FILTER (WHERE a.action = 'delete')::int AS deleted_count,
       count(a.id)::int AS total_actions
     FROM users u
     LEFT JOIN audit_logs a ON a.user_id = u.id ${dateClause}
     GROUP BY u.id, u.name, u.username, u.role, u.is_active
     ORDER BY total_actions DESC, u.name ASC`,
  )).rows;

  res.json({ data: rows.map(camelRow) });
}));

r.delete('/cases/:id', auth, staffOnly, h(async (req, res) => {
  const id = idOf(req);
  const rs = await pool.query('UPDATE cases SET deleted_at=now(),updated_by=$2 WHERE id=$1 AND deleted_at IS NULL', [id, res.locals.user.id]);
  if (!rs.rowCount) throw new HttpError(404, 'not_found', 'Case not found');
  logAudit(res.locals.user.id, 'cases', id, 'delete', null);
  res.json({ data: true });
}));

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: {
  ...helmet.contentSecurityPolicy.getDefaultDirectives(),
  'style-src': ["'self'", 'https:', "'unsafe-inline'"], 'font-src': ["'self'", 'https:', 'data:'] } } }));
const origins = (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: origins.length === 1 ? origins[0] : origins, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use('/api/v1', r);

const dist = path.join(__dirname, '../../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('/{*splat}', (_q, res) => { res.sendFile(path.join(dist, 'index.html')); });
}

app.use((err: unknown, _q: Request, res: Response, _n: NextFunction) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: { code: 'validation_failed', message: 'Check the highlighted fields', fields: Object.fromEntries(err.issues.map((i) => [i.path.join('.'), i.message])) } });
  } else if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
  } else if ((err as { code?: string }).code === '23505') {
    res.status(409).json({ error: { code: 'duplicate', message: 'A case with this car number already exists', fields: { carNumber: 'Already exists' } } });
  } else {
    console.error(JSON.stringify({ level: 'error', message: String(err) }));
    res.status(500).json({ error: { code: 'server_error', message: 'Something went wrong. Try again.' } });
  }
});

app.listen(Number(process.env.PORT ?? 3000), () => {
  console.log(JSON.stringify({ level: 'info', message: 'server started' }));
});
