import { handle, json } from '@/lib/http';
import { orderForCustomer, testPay, toPublicOrder } from '@/lib/orders';

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { order, kiosk } = await orderForCustomer(id, req.headers.get('x-order-key'));
  return json(await toPublicOrder(await testPay(order), kiosk));
});
