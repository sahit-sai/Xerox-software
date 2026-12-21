import { handle, json, readJson } from '@/lib/http';
import { authenticateAgent } from '@/lib/agent-auth';
import { db } from '@/lib/db';

const STATES = new Set(['ready', 'printing', 'paper_out', 'jam', 'offline', 'error', 'unknown']);

export const POST = handle(async (req: Request) => {
  const kiosk = await authenticateAgent(req);
  const b = await readJson<{ printerState?: string; message?: string; version?: string }>(req);
  const state = STATES.has(b.printerState ?? '') ? b.printerState! : 'unknown';
  await db()`
    update kiosks set printer_state = ${state}, printer_message = ${b.message?.slice(0, 300) ?? null},
      agent_version = ${b.version?.slice(0, 40) ?? null}, last_seen_at = now(), updated_at = now()
    where id = ${kiosk.id}`;
  return json({ ok: true, enabled: kiosk.enabled, serverTime: new Date().toISOString() });
});
