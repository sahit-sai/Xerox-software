import 'server-only';
import { cookies } from 'next/headers';
import { env } from './env';
import { sign, safeEqual, sha256 } from './crypto';
import { HttpError } from './http';

const COOKIE = 'pq_owner';
const TTL_SECONDS = 7 * 24 * 3600;

export function checkOwnerPassword(password: string): boolean {
  if (!env.ownerPassword) return false;
  // Compare hashes so the timing does not leak the length.
  return safeEqual(sha256(password), sha256(env.ownerPassword));
}

export async function startOwnerSession() {
  const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  // Changing OWNER_PASSWORD signs everyone out.
  const payload = `${exp}.${sha256(env.ownerPassword ?? '').slice(0, 12)}`;
  (await cookies()).set(COOKIE, `${payload}.${sign('owner:' + payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: TTL_SECONDS,
  });
}

export async function endOwnerSession() {
  (await cookies()).delete(COOKIE);
}

export async function isOwner(): Promise<boolean> {
  if (!env.appSecret || !env.ownerPassword) return false;
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return false;
  const [exp, pw, sig] = raw.split('.');
  if (!exp || !pw || !sig) return false;
  if (Number(exp) < Date.now() / 1000) return false;
  if (pw !== sha256(env.ownerPassword).slice(0, 12)) return false;
  return safeEqual(sign(`owner:${exp}.${pw}`), sig);
}

export async function requireOwner() {
  if (!(await isOwner())) throw new HttpError(401, 'Please sign in again.');
}
