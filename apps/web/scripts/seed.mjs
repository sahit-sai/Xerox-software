// Creates a demo kiosk for local development and prints its device key.
// Usage: DATABASE_URL=... pnpm db:seed [CODE]
import postgres from 'postgres';
import { createHash, randomBytes } from 'node:crypto';

const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
const code = (process.argv[2] ?? 'DEMO01').toUpperCase();
const key = process.env.SEED_DEVICE_KEY ?? randomBytes(32).toString('base64url');
const hash = createHash('sha256').update(key).digest('hex');
try {
  await sql`
    insert into kiosks (code, name, location, supports_colour, supports_duplex, duplex_discount_pct, paper_level, paper_capacity, device_key_hash)
    values (${code}, 'Demo Library', 'Ground floor', true, true, 10, 500, 500, ${hash})
    on conflict (code) do update set device_key_hash = excluded.device_key_hash`;
  console.log(`Kiosk ${code} ready.\n\nPRINTQ_KIOSK_CODE=${code}\nPRINTQ_DEVICE_KEY=${key}`);
} finally {
  await sql.end();
}
