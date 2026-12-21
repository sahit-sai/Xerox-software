import { handle, json } from '@/lib/http';
import { authenticateAgent } from '@/lib/agent-auth';
import { claimNext } from '@/lib/orders';
import { db } from '@/lib/db';

export const POST = handle(async (req: Request) => {
  const kiosk = await authenticateAgent(req);
  await db()`update kiosks set last_seen_at = now() where id = ${kiosk.id}`;
  if (!kiosk.enabled) return json({ job: null });
  return json({ job: await claimNext(kiosk) });
});
