import dns from 'node:dns';
import net from 'node:net';
import { Pool, QueryResult, QueryResultRow } from 'pg';
import { ENV } from './env.js';

let pool: Pool | null = null;

const fallbackResolver = new dns.Resolver();
fallbackResolver.setServers(['8.8.8.8', '1.1.1.1']);

/**
 * Resolves hostnames via the OS DNS first and falls back to public DNS
 * (8.8.8.8 / 1.1.1.1) when the local/hotspot DNS refuses queries (ENOTFOUND).
 */
const lookupWithFallback: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, options, (err, address, family) => {
    if (!err) {
      return callback(null, address as any, family);
    }

    fallbackResolver.resolve4(hostname, (resolveErr, addresses) => {
      if (resolveErr || !addresses || addresses.length === 0) {
        return callback(err, address as any, family);
      }

      if (options && typeof options === 'object' && options.all) {
        return callback(
          null,
          addresses.map((addr) => ({ address: addr, family: 4 }))
        );
      }

      return callback(null, addresses[0], 4);
    });
  });
};

function createSocketWithDnsFallback(): net.Socket {
  const socket = new net.Socket();
  const originalConnect = socket.connect.bind(socket);
  socket.connect = ((...args: any[]) => {
    if (typeof args[0] === 'number' && typeof args[1] === 'string') {
      const [port, host, cb] = args;
      return originalConnect({ port, host, lookup: lookupWithFallback }, cb);
    }
    return (originalConnect as any)(...args);
  }) as typeof socket.connect;
  return socket;
}

export function getDbPool(): Pool {
  if (!pool) {
    const connectionString = ENV.DATABASE_URL;

    if (!connectionString) {
      console.warn('⚠️ DATABASE_URL is not defined in environment variables. Database operations will fail.');
    }

    const isLocalhost = connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

    pool = new Pool({
      connectionString,
      ssl: isLocalhost || !connectionString
        ? false
        : {
            rejectUnauthorized: false, // Standard for Neon serverless PostgreSQL
          },
      stream: isLocalhost || !connectionString ? undefined : createSocketWithDnsFallback,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });

    pool.on('error', (err) => {
      console.error('Unexpected error on idle database client', err);
    });
  }

  return pool;
}

export async function query<T extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<QueryResult<T>> {
  const p = getDbPool();
  const start = Date.now();
  try {
    const res = await p.query<T>(text, params);
    const duration = Date.now() - start;
    if (process.env.DEBUG_SQL === 'true') {
      console.log('Executed query', { text, duration, rows: res.rowCount });
    }
    return res;
  } catch (error) {
    console.error('Database query error:', { text, params, error });
    throw error;
  }
}

export async function getClient() {
  const p = getDbPool();
  return await p.connect();
}
