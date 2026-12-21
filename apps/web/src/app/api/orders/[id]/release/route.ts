import { handle, json, readJson } from '@/lib/http';
import { orderForCustomer, releaseHeld, toPublicOrder } from '@/lib/orders';

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { order, kiosk } = await orderForCustomer(id, req.headers.get('x-order-key'));
  const b = await readJson<{ presence?: string }>(req);
  return json(await toPublicOrder(await releaseHeld(order, kiosk, b.presence ?? null), kiosk));
});
