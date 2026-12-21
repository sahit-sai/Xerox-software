import { handle, json } from '@/lib/http';
import { orderForCustomer, processUpload, toPublicOrder } from '@/lib/orders';

export const maxDuration = 60;

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { order, kiosk } = await orderForCustomer(id, req.headers.get('x-order-key'));
  return json(await toPublicOrder(await processUpload(order), kiosk));
});
