'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { checkOwnerPassword, endOwnerSession, requireOwner, startOwnerSession } from '@/lib/owner-auth';
import { db } from '@/lib/db';
import { randomKey, sha256 } from '@/lib/crypto';
import { generateKioskCode } from '@/lib/kiosks';
import { ownerCancel, ownerRefund, ownerRequeue } from '@/lib/orders';
import { HttpError } from '@/lib/http';

export type ActionState = { error?: string; ok?: string; deviceKey?: string; code?: string } | null;

const attempts = new Map<string, { n: number; until: number }>();

export async function login(_: ActionState, form: FormData): Promise<ActionState> {
  // Simple brake on password guessing, per server instance.
  const slot = attempts.get('owner') ?? { n: 0, until: 0 };
  if (slot.until > Date.now()) return { error: 'Too many attempts. Wait a minute and try again.' };
  if (!checkOwnerPassword(String(form.get('password') ?? ''))) {
    slot.n += 1;
    if (slot.n >= 5) Object.assign(slot, { n: 0, until: Date.now() + 60_000 });
    attempts.set('owner', slot);
    return { error: 'That password is not right.' };
  }
  attempts.delete('owner');
  await startOwnerSession();
  redirect('/owner');
}

export async function logout() {
  await endOwnerSession();
  redirect('/owner');
}

function int(form: FormData, name: string, min: number, max: number, scale = 1): number {
  const raw = Number(String(form.get(name) ?? '').trim());
  if (!Number.isFinite(raw)) throw new HttpError(400, `${name} must be a number`);
  const v = Math.round(raw * scale);
  if (v < min * scale || v > max * scale) throw new HttpError(400, `${name} must be between ${min} and ${max}`);
  return v;
}

async function guard<T>(fn: () => Promise<T>): Promise<T | ActionState> {
  try {
    await requireOwner();
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return { error: e.message };
    throw e;
  }
}

export async function createKiosk(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const name = String(form.get('name') ?? '').trim();
    if (name.length < 2) return { error: 'Give the kiosk a name customers will recognise.' };
    let code = String(form.get('code') ?? '').trim().toUpperCase();
    if (!code) code = generateKioskCode();
    if (!/^[A-Z0-9]{4,12}$/.test(code)) return { error: 'Codes are 4 to 12 letters or numbers.' };
    const deviceKey = randomKey(32);
    try {
      await db()`
        insert into kiosks (code, name, location, supports_colour, supports_duplex, device_key_hash)
        values (${code}, ${name}, ${String(form.get('location') ?? '').trim()},
                ${form.get('supports_colour') === 'on'}, ${form.get('supports_duplex') === 'on'}, ${sha256(deviceKey)})`;
    } catch (e) {
      if (String(e).includes('duplicate')) return { error: `The code ${code} is already taken.` };
      throw e;
    }
    revalidatePath('/owner/kiosks');
    return { ok: 'Kiosk created', deviceKey, code };
  }) as Promise<ActionState>;
}

export async function updateKiosk(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = String(form.get('id'));
    await db()`
      update kiosks set
        name = ${String(form.get('name') ?? '').trim()},
        location = ${String(form.get('location') ?? '').trim()},
        enabled = ${form.get('enabled') === 'on'},
        supports_colour = ${form.get('supports_colour') === 'on'},
        supports_duplex = ${form.get('supports_duplex') === 'on'},
        rate_bw_paise = ${int(form, 'rate_bw', 0.5, 100, 100)},
        rate_colour_paise = ${int(form, 'rate_colour', 0.5, 200, 100)},
        duplex_discount_pct = ${int(form, 'duplex_discount_pct', 0, 50)},
        cost_bw_paise = ${int(form, 'cost_bw', 0, 100, 100)},
        cost_colour_paise = ${int(form, 'cost_colour', 0, 200, 100)},
        paper_capacity = ${int(form, 'paper_capacity', 10, 5000)},
        updated_at = now()
      where id = ${id}`;
    revalidatePath('/owner', 'layout');
    return { ok: 'Saved' };
  }) as Promise<ActionState>;
}

export async function setPaper(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = String(form.get('id'));
    const full = form.get('full') === '1';
    if (full) {
      await db()`update kiosks set paper_level = paper_capacity, updated_at = now() where id = ${id}`;
    } else {
      const n = int(form, 'paper_level', 0, 5000);
      await db()`update kiosks set paper_level = least(${n}, paper_capacity), updated_at = now() where id = ${id}`;
    }
    await db()`insert into order_events (kiosk_id, type, detail) values (${id}, 'paper_set', ${db().json({ full })})`;
    revalidatePath('/owner', 'layout');
    return { ok: 'Paper level updated' };
  }) as Promise<ActionState>;
}

export async function rotateKey(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = String(form.get('id'));
    const deviceKey = randomKey(32);
    const [k] = await db()<{ code: string }[]>`
      update kiosks set device_key_hash = ${sha256(deviceKey)}, updated_at = now() where id = ${id} returning code`;
    return { ok: 'New device key created. The old key stopped working.', deviceKey, code: k?.code };
  }) as Promise<ActionState>;
}

export async function orderAction(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = String(form.get('id'));
    const act = String(form.get('action'));
    if (act === 'cancel') await ownerCancel(id);
    else if (act === 'requeue') await ownerRequeue(id);
    else if (act === 'refund') await ownerRefund(id);
    else return { error: 'Unknown action' };
    revalidatePath('/owner', 'layout');
    return { ok: act === 'cancel' ? 'Cancelled' : act === 'requeue' ? 'Back in the queue' : 'Refund started' };
  }) as Promise<ActionState>;
}
