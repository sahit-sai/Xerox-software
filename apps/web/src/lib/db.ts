import 'server-only';
import postgres from 'postgres';
import { env } from './env';

declare global {
  // eslint-disable-next-line no-var
  var __printqSql: postgres.Sql | undefined;
}

export class NotConfiguredError extends Error {
  constructor(what: string) {
    super(`${what} is not configured`);
  }
}

function connect(): postgres.Sql {
  if (!env.databaseUrl) throw new NotConfiguredError('Database');
  return postgres(env.databaseUrl, {
    max: process.env.VERCEL ? 1 : 5,
    idle_timeout: 20,
    connect_timeout: 10,
    // Supabase's transaction pooler (port 6543) does not support prepared statements.
    prepare: false,
    types: { bigint: postgres.BigInt },
  });
}

export function db(): postgres.Sql {
  if (!globalThis.__printqSql) globalThis.__printqSql = connect();
  return globalThis.__printqSql;
}
