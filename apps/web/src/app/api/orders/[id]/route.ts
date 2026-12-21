import { handle, json } from '@/lib/http';
import { orderForCustomer, toPublicOrder } from '@/lib/orders';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { order, kiosk } = await orderForCustomer(id, req.headers.get('x-order-key'));
  return json(await toPublicOrder(order, kiosk));
});
