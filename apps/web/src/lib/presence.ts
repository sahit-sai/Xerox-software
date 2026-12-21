import 'server-only';
import { sign, safeEqual } from './crypto';

/**
 * The kiosk screen's QR code carries a proof that changes every minute.
 * An order created with a fresh proof prints straight away. One created from
 * an old or shared link is held until the customer scans the screen, so prints
 * never sit in the tray for someone who is not there.
 */
const STEP_SECONDS = 60;
const VALID_STEPS = 15;

export function presenceProof(kioskCode: string, now = Date.now()): string {
  const step = Math.floor(now / 1000 / STEP_SECONDS);
  return `${step.toString(36)}.${sign(`presence:${kioskCode}:${step}`).slice(0, 16)}`;
}

export function checkPresence(kioskCode: string, proof: string | null | undefined, now = Date.now()): boolean {
  if (!proof) return false;
  const [stepStr, sig] = proof.split('.');
  const step = parseInt(stepStr, 36);
  if (!Number.isFinite(step) || !sig) return false;
  const current = Math.floor(now / 1000 / STEP_SECONDS);
  if (step > current + 1 || current - step > VALID_STEPS) return false;
  return safeEqual(sign(`presence:${kioskCode}:${step}`).slice(0, 16), sig);
}
