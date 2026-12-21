import { handle, json, fail } from '@/lib/http';
import { env } from '@/lib/env';
import { safeEqual } from '@/lib/crypto';
import { runMaintenance } from '@/lib/orders';

export const maxDuration = 60;

export const GET = handle(async (req: Request) => {
  const auth = req.headers.get('authorization') ?? '';
  if (!env.cronSecret || !safeEqual(auth, `Bearer ${env.cronSecret}`)) return fail(401, 'Unauthorized');
  return json(await runMaintenance());
});
