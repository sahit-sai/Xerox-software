import { handle, json, readJson } from '@/lib/http';
import { checkout, orderForCustomer } from '@/lib/orders';

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { order, kiosk } = await orderForCustomer(id, req.headers.get('x-order-key'));
  const b = await readJson<{ pageRange?: string; copies?: number; colour?: boolean; duplex?: boolean }>(req);
  return json(
    await checkout(order, kiosk, {
      pageRange: b.pageRange ?? null,
      copies: Number(b.copies ?? 1),
      colour: !!b.colour,
      duplex: !!b.duplex,
    }),
  );
});
