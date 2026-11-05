import { Pool } from 'pg';
import { SecretaryConfigError } from './errors';

/** secretary_access database (CNPG cluster cfdb2, namespace amirhossein-beigi), reached with a role that only sees the two secretary tables. Connection string: SECRETARY_DB_URL. */
let pool: Pool | null = null;

export const secretaryDb = (): Pool => {
  if (!pool) {
    const connectionString = process.env.SECRETARY_DB_URL;
    if (!connectionString) throw new SecretaryConfigError('SECRETARY_DB_URL is not set');
    pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5_000 });
    pool.on('error', error => console.error('[secretary-gw] db pool error', error.message));
  }
  return pool;
};

