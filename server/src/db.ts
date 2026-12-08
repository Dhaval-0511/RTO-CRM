import 'dotenv/config';
import { Pool, types } from 'pg';

types.setTypeParser(1082, (v) => v); // keep DATE as 'YYYY-MM-DD'
export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
