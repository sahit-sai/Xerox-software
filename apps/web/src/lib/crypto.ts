import 'server-only';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from './env';

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function randomKey(bytes = 24): string {
  return randomBytes(bytes).toString('base64url');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function secret(): string {
  if (!env.appSecret) throw new Error('APP_SECRET is not configured');
  return env.appSecret;
}

export function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

export function hmacHex(key: string, payload: string): string {
  return createHmac('sha256', key).update(payload).digest('hex');
}
