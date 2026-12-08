import bcrypt from 'bcrypt';
import { pool } from './db';

const STAFF_ACCOUNTS = [
  { name: 'Rahul Sharma', username: 'rahul', email: 'rahul.sharma@gmail.com', password: 'Staff@1234' },
  { name: 'Priya Verma', username: 'priya', email: 'priya.verma@gmail.com', password: 'Staff@5678' },
];

const FINANCE_COMPANIES = [
  { name: 'HDFC Bank Auto Loans', phone: '9825011101' },
  { name: 'ICICI Bank Vehicle Finance', phone: '9825011102' },
  { name: 'Bajaj Finance Ltd', phone: '9825011103' },
  { name: 'Mahindra Finance', phone: '9825011104' },
  { name: 'Kotak Mahindra Prime', phone: '9825011105' },
];

const RTO_AGENTS = [
  { name: 'Suresh Desai', phone: '9879022201' },
  { name: 'Mahesh Prajapati', phone: '9879022202' },
  { name: 'Kiran Solanki', phone: '9879022203' },
  { name: 'Vikram Rathod', phone: '9879022204' },
];

const SAMPLE_CASES = [
  {
    customerName: 'Amitabh Joshi', customerPhone: '9898010001', carNumber: 'GJ01AB1234',
    finance: 'HDFC Bank Auto Loans', agent: 'Suresh Desai',
    financeNocStatus: 'done', financeNocDate: '2026-11-10',
    hpCancelStatus: 'in_progress', hpCancelDate: null,
    hpTransferStatus: 'pending', hpTransferDate: null,
    hpEnterStatus: 'not_applicable', hpEnterDate: null,
    permitFitnessStatus: 'done', permitFitnessDate: '2026-11-15',
    dealerRocStatus: 'pending', dealerRocDate: null,
    notes: 'Original RC submitted to Ahmedabad RTO.',
  },
  {
    customerName: 'Bhavesh Chauhan', customerPhone: '9898010002', carNumber: 'GJ05CD4567',
    finance: 'ICICI Bank Vehicle Finance', agent: 'Mahesh Prajapati',
    financeNocStatus: 'done', financeNocDate: '2026-11-12',
    hpCancelStatus: 'done', hpCancelDate: '2026-11-18',
    hpTransferStatus: 'in_progress', hpTransferDate: null,
    hpEnterStatus: 'pending', hpEnterDate: null,
    permitFitnessStatus: 'not_applicable', permitFitnessDate: null,
    dealerRocStatus: 'done', dealerRocDate: '2026-11-14',
    notes: 'Form 35 verified; transfer under process at Surat RTO.',
  },
  {
    customerName: 'Chetan Parmar', customerPhone: '9898010003', carNumber: 'GJ03EF7890',
    finance: 'Bajaj Finance Ltd', agent: 'Kiran Solanki',
    financeNocStatus: 'in_progress', financeNocDate: null,
    hpCancelStatus: 'pending', hpCancelDate: null,
    hpTransferStatus: 'pending', hpTransferDate: null,
    hpEnterStatus: 'pending', hpEnterDate: null,
    permitFitnessStatus: 'pending', permitFitnessDate: null,
    dealerRocStatus: 'pending', dealerRocDate: null,
    notes: 'Awaiting foreclosure letter from Bajaj Finance.',
  },
  {
    customerName: 'Deepak Trivedi', customerPhone: '9898010004', carNumber: 'GJ18GH2345',
    finance: 'Mahindra Finance', agent: 'Vikram Rathod',
    financeNocStatus: 'done', financeNocDate: '2026-10-28',
    hpCancelStatus: 'done', hpCancelDate: '2026-11-02',
    hpTransferStatus: 'done', hpTransferDate: '2026-11-08',
    hpEnterStatus: 'done', hpEnterDate: '2026-11-11',
    permitFitnessStatus: 'done', permitFitnessDate: '2026-11-14',
    dealerRocStatus: 'done', dealerRocDate: '2026-11-16',
    notes: 'All RTO work completed and smart card dispatched.',
  },
  {
    customerName: 'Ekta Mehta', customerPhone: '9898010005', carNumber: 'GJ06JK5678',
    finance: 'Kotak Mahindra Prime', agent: 'Suresh Desai',
    financeNocStatus: 'pending', financeNocDate: null,
    hpCancelStatus: 'not_applicable', hpCancelDate: null,
    hpTransferStatus: 'pending', hpTransferDate: null,
    hpEnterStatus: 'in_progress', hpEnterDate: null,
    permitFitnessStatus: 'done', permitFitnessDate: '2026-11-20',
    dealerRocStatus: 'in_progress', dealerRocDate: null,
    notes: 'New hypothecation entry in progress.',
  },
  {
    customerName: 'Farhan Shaikh', customerPhone: '9898010006', carNumber: 'GJ01LM9012',
    finance: 'HDFC Bank Auto Loans', agent: 'Mahesh Prajapati',
    financeNocStatus: 'done', financeNocDate: '2026-11-19',
    hpCancelStatus: 'in_progress', hpCancelDate: null,
    hpTransferStatus: 'pending', hpTransferDate: null,
    hpEnterStatus: 'pending', hpEnterDate: null,
    permitFitnessStatus: 'in_progress', permitFitnessDate: null,
    dealerRocStatus: 'pending', dealerRocDate: null,
    notes: 'Commercial permit renewal queued.',
  },
  {
    customerName: 'Gaurav Jadeja', customerPhone: '9898010007', carNumber: 'GJ10NP3456',
    finance: 'ICICI Bank Vehicle Finance', agent: 'Kiran Solanki',
    financeNocStatus: 'done', financeNocDate: '2026-11-22',
    hpCancelStatus: 'done', hpCancelDate: '2026-11-25',
    hpTransferStatus: 'not_applicable', hpTransferDate: null,
    hpEnterStatus: 'done', hpEnterDate: '2026-11-29',
    permitFitnessStatus: 'not_applicable', permitFitnessDate: null,
    dealerRocStatus: 'done', dealerRocDate: '2026-11-30',
    notes: 'Refinance HP enter completed.',
  },
  {
    customerName: 'Harshad Gohil', customerPhone: '9898010008', carNumber: 'GJ04QR6789',
    finance: 'Bajaj Finance Ltd', agent: 'Vikram Rathod',
    financeNocStatus: 'in_progress', financeNocDate: null,
    hpCancelStatus: 'pending', hpCancelDate: null,
    hpTransferStatus: 'in_progress', hpTransferDate: null,
    hpEnterStatus: 'not_applicable', hpEnterDate: null,
    permitFitnessStatus: 'done', permitFitnessDate: '2026-12-01',
    dealerRocStatus: 'pending', dealerRocDate: null,
    notes: 'Insurance copy updated for fitness.',
  },
  {
    customerName: 'Ishita Pandya', customerPhone: '9898010009', carNumber: 'GJ27ST1122',
    finance: 'Mahindra Finance', agent: 'Suresh Desai',
    financeNocStatus: 'done', financeNocDate: '2026-12-02',
    hpCancelStatus: 'done', hpCancelDate: '2026-12-04',
    hpTransferStatus: 'pending', hpTransferDate: null,
    hpEnterStatus: 'pending', hpEnterDate: null,
    permitFitnessStatus: 'pending', permitFitnessDate: null,
    dealerRocStatus: 'in_progress', dealerRocDate: null,
    notes: 'Buyer KYC pending for ownership transfer.',
  },
  {
    customerName: 'Jignesh Thakkar', customerPhone: '9898010010', carNumber: 'GJ02UV3344',
    finance: 'Kotak Mahindra Prime', agent: 'Mahesh Prajapati',
    financeNocStatus: 'pending', financeNocDate: null,
    hpCancelStatus: 'pending', hpCancelDate: null,
    hpTransferStatus: 'pending', hpTransferDate: null,
    hpEnterStatus: 'in_progress', hpEnterDate: null,
    permitFitnessStatus: 'in_progress', permitFitnessDate: null,
    dealerRocStatus: 'done', dealerRocDate: '2026-12-05',
    notes: 'Dealer ROC received; awaiting tax receipt.',
  },
];

async function main(): Promise<void> {
  const staffIds: string[] = [];
  for (const s of STAFF_ACCOUNTS) {
    const hash = await bcrypt.hash(s.password, 12);
    const res = await pool.query(
      `INSERT INTO users(name, username, email, password_hash, role)
       VALUES($1, $2, $3, $4, 'staff')
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, username = EXCLUDED.username
       RETURNING id`,
      [s.name, s.username, s.email, hash],
    );
    staffIds.push(res.rows[0].id as string);
    console.log('staff ready:', s.username, s.email);
  }

  const finMap = new Map<string, string>();
  for (const f of FINANCE_COMPANIES) {
    await pool.query(
      `INSERT INTO finance_companies(name, phone) VALUES($1, $2) ON CONFLICT (lower(name)) DO NOTHING`,
      [f.name, f.phone],
    );
    const r = await pool.query(`SELECT id FROM finance_companies WHERE lower(name)=lower($1)`, [f.name]);
    finMap.set(f.name, r.rows[0].id as string);
  }

  const agentMap = new Map<string, string>();
  for (const a of RTO_AGENTS) {
    await pool.query(
      `INSERT INTO rto_agents(name, phone) VALUES($1, $2) ON CONFLICT (lower(name), COALESCE(phone,'')) DO NOTHING`,
      [a.name, a.phone],
    );
    const r = await pool.query(`SELECT id FROM rto_agents WHERE lower(name)=lower($1)`, [a.name]);
    agentMap.set(a.name, r.rows[0].id as string);
  }

  for (let i = 0; i < SAMPLE_CASES.length; i++) {
    const c = SAMPLE_CASES[i];
    const existing = await pool.query(`SELECT id FROM cases WHERE car_number=$1 AND deleted_at IS NULL`, [c.carNumber]);
    if (existing.rowCount) continue;

    const uid = staffIds[i % staffIds.length];
    const cu = await pool.query(`INSERT INTO customers(name, phone) VALUES($1, $2) RETURNING id`, [c.customerName, c.customerPhone]);
    await pool.query(
      `INSERT INTO cases(
        customer_id, car_number, finance_company_id, rto_agent_id,
        finance_noc_status, finance_noc_date,
        hp_cancel_status, hp_cancel_date,
        hp_transfer_status, hp_transfer_date,
        hp_enter_status, hp_enter_date,
        permit_fitness_status, permit_fitness_date,
        dealer_roc_status, dealer_roc_date,
        notes, created_by, updated_by
      ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18)`,
      [
        cu.rows[0].id, c.carNumber, finMap.get(c.finance) ?? null, agentMap.get(c.agent) ?? null,
        c.financeNocStatus, c.financeNocDate,
        c.hpCancelStatus, c.hpCancelDate,
        c.hpTransferStatus, c.hpTransferDate,
        c.hpEnterStatus, c.hpEnterDate,
        c.permitFitnessStatus, c.permitFitnessDate,
        c.dealerRocStatus, c.dealerRocDate,
        c.notes, uid,
      ],
    );
    console.log('seeded case:', c.carNumber);
  }

  await pool.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
