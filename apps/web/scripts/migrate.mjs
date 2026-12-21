// Applies supabase/migrations/*.sql in order, once each. Usage: DATABASE_URL=... pnpm db:migrate
import postgres from 'postgres';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Set DATABASE_URL first (use the Supabase "Session pooler" or direct connection string).');
  process.exit(1);
}
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../supabase/migrations');
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
try {
  await sql`create table if not exists _printq_migrations (name text primary key, applied_at timestamptz not null default now())`;
  const done = new Set((await sql`select name from _printq_migrations`).map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    const text = await readFile(path.join(dir, f), 'utf8');
    await sql.begin(async (tx) => {
      await tx.unsafe(text);
      await tx`insert into _printq_migrations (name) values (${f})`;
    });
    console.log('applied', f);
  }
  console.log('database is up to date');
} finally {
  await sql.end();
}
