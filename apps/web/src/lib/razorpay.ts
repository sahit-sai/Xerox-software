import 'server-only';
import { createHmac } from 'node:crypto';
import { env } from './env';
import { safeEqual } from './crypto';

const API = 'https://api.razorpay.com/v1';

function auth() {
  return 'Basic ' + Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
}

async function call<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { Authorization: auth(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (json as any)?.error?.description ?? `HTTP ${res.status}`;
    throw new Error(`Razorpay: ${msg}`);
  }
  return json as T;
}

export function createRazorpayOrder(amountPaise: number, receipt: string, notes: Record<string, string>) {
  return call<{ id: string; amount: number; currency: string }>('/orders', {
    amount: amountPaise,
    currency: 'INR',
    receipt: receipt.slice(0, 40),
    notes,
  });
}

export function refundPayment(paymentId: string, amountPaise: number, notes: Record<string, string>) {
  return call<{ id: string; status: string }>(`/payments/${paymentId}/refund`, {
    amount: amountPaise,
    speed: 'normal',
    notes,
  });
}

export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string): boolean {
  if (!env.razorpayKeySecret) return false;
  const expected = createHmac('sha256', env.razorpayKeySecret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqual(expected, signature);
}

export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!env.razorpayWebhookSecret || !signature) return false;
  const expected = createHmac('sha256', env.razorpayWebhookSecret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}
