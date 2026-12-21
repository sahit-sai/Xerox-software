import { json } from '@/lib/http';
import { db } from '@/lib/db';
import { paymentMode, storageMode } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function GET() {
  let database = 'ok';
  try {
    await db()`select 1`;
  } catch {
    database = 'unavailable';
  }
  return json({ database, payments: paymentMode(), storage: storageMode() }, database === 'ok' ? 200 : 503);
}
