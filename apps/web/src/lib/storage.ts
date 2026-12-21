import 'server-only';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { env, storageMode } from './env';
import { sign, safeEqual } from './crypto';

export interface UploadTarget {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
}

const MAX_KEY = /^[a-zA-Z0-9/_.-]{1,200}$/;

function assertKey(key: string) {
  if (!MAX_KEY.test(key) || key.includes('..')) throw new Error('Invalid storage key');
}

// --- Supabase Storage (production) ---------------------------------------

function sbHeaders(extra: Record<string, string> = {}) {
  return {
    Authorization: `Bearer ${env.supabaseServiceKey}`,
    apikey: env.supabaseServiceKey!,
    ...extra,
  };
}

function sbUrl(p: string) {
  return `${env.supabaseUrl!.replace(/\/$/, '')}/storage/v1${p}`;
}

async function sbCheck(res: Response, what: string) {
  if (!res.ok) throw new Error(`Storage ${what} failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return res;
}

// --- Local disk (development, single-server hosting) ------------------------

function localPath(key: string) {
  return path.resolve(process.cwd(), env.localStorageDir, key);
}

/** Signed URL for the built-in /api/files route. */
export function localFileUrl(key: string, op: 'get' | 'put', ttlSeconds: number) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = sign(`${op}:${key}:${exp}`);
  return `/api/files/${key}?op=${op}&exp=${exp}&sig=${sig}`;
}

export function verifyLocalFileUrl(key: string, op: string, exp: string | null, sig: string | null) {
  if (!exp || !sig) return false;
  if (Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sign(`${op}:${key}:${exp}`), sig);
}

// --- Public API ---------------------------------------------------------------

export async function createUploadTarget(key: string, mime: string): Promise<UploadTarget> {
  assertKey(key);
  if (storageMode() === 'supabase') {
    const res = await sbCheck(
      await fetch(sbUrl(`/object/upload/sign/${env.storageBucket}/${key}`), {
        method: 'POST',
        headers: sbHeaders({ 'Content-Type': 'application/json' }),
        body: '{}',
      }),
      'sign upload',
    );
    const { url } = (await res.json()) as { url: string };
    return { url: sbUrl(url), method: 'PUT', headers: { 'Content-Type': mime, 'x-upsert': 'true' } };
  }
  return { url: localFileUrl(key, 'put', 15 * 60), method: 'PUT', headers: { 'Content-Type': mime } };
}

export async function readObject(key: string): Promise<Buffer> {
  assertKey(key);
  if (storageMode() === 'supabase') {
    const res = await sbCheck(
      await fetch(sbUrl(`/object/${env.storageBucket}/${key}`), { headers: sbHeaders() }),
      'read',
    );
    return Buffer.from(await res.arrayBuffer());
  }
  return fs.readFile(localPath(key));
}

export async function writeObject(key: string, data: Buffer, mime: string): Promise<void> {
  assertKey(key);
  if (storageMode() === 'supabase') {
    await sbCheck(
      await fetch(sbUrl(`/object/${env.storageBucket}/${key}`), {
        method: 'POST',
        headers: sbHeaders({ 'Content-Type': mime, 'x-upsert': 'true' }),
        body: new Uint8Array(data),
      }),
      'write',
    );
    return;
  }
  const p = localPath(key);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, data);
}

/** Short-lived download link for the kiosk agent. Absolute for Supabase, relative for local. */
export async function downloadUrl(key: string, ttlSeconds = 600): Promise<string> {
  assertKey(key);
  if (storageMode() === 'supabase') {
    const res = await sbCheck(
      await fetch(sbUrl(`/object/sign/${env.storageBucket}/${key}`), {
        method: 'POST',
        headers: sbHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ expiresIn: ttlSeconds }),
      }),
      'sign download',
    );
    const { signedURL } = (await res.json()) as { signedURL: string };
    return sbUrl(signedURL);
  }
  return localFileUrl(key, 'get', ttlSeconds);
}

export async function removeObjects(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  keys.forEach(assertKey);
  if (storageMode() === 'supabase') {
    await sbCheck(
      await fetch(sbUrl(`/object/${env.storageBucket}`), {
        method: 'DELETE',
        headers: sbHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ prefixes: keys }),
      }),
      'delete',
    );
    return;
  }
  await Promise.all(keys.map((k) => fs.rm(localPath(k), { force: true })));
}

export async function writeLocalUpload(key: string, data: Buffer) {
  assertKey(key);
  const p = localPath(key);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, data);
}
