import 'server-only';
import { db } from './db';
import { sha256, safeEqual } from './crypto';
import { HttpError } from './http';
import type { KioskRow } from './types';

/**
 * Kiosk agents authenticate with their kiosk code and a device key that the
 * owner copies onto the Raspberry Pi once. Only a hash of the key is stored.
 * Requests travel over HTTPS, so a bearer key is enough.
 */
export async function authenticateAgent(req: Request): Promise<KioskRow> {
  const code = req.headers.get('x-kiosk-code')?.toUpperCase() ?? '';
  const auth = req.headers.get('authorization') ?? '';
  const key = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!/^[A-Z0-9]{4,12}$/.test(code) || key.length < 20) throw new HttpError(401, 'Missing kiosk credentials');
  const [kiosk] = await db()<KioskRow[]>`select * from kiosks where code = ${code}`;
  if (!kiosk || !safeEqual(kiosk.device_key_hash, sha256(key))) throw new HttpError(401, 'Invalid kiosk credentials');
  return kiosk;
}
