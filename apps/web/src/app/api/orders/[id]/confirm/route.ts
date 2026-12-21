import { handle, json, readJson } from '@/lib/http';
import { confirmCheckout, orderForCustomer, toPublicOrder } from '@/lib/orders';

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { order, kiosk } = await orderForCustomer(id, req.headers.get('x-order-key'));
  const b = await readJson<{ rpOrderId: string; paymentId: string; signature: string }>(req);
  const paid = await confirmCheckout(order, {
    rpOrderId: String(b.rpOrderId ?? ''),
    paymentId: String(b.paymentId ?? ''),
    signature: String(b.signature ?? ''),
  });
  return json(await toPublicOrder(paid, kiosk));
});
