import { handle, json } from '@/lib/http';
import { publicKiosk, requireKiosk } from '@/lib/kiosks';
import { presenceProof } from '@/lib/presence';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Everything the kiosk's display needs, refreshed every few seconds. */
export const GET = handle(async (req: Request, ctx: { params: Promise<{ code: string }> }) => {
  const { code } = await ctx.params;
  const kiosk = await requireKiosk(code);
  const sql = db();
  const [printing] = await sql<{ token_no: number; printed_sheets: number; sheets: number }[]>`
    select token_no, printed_sheets, sheets from orders where kiosk_id = ${kiosk.id} and status = 'printing' limit 1`;
  const next = await sql<{ token_no: number }[]>`
    select token_no from orders where kiosk_id = ${kiosk.id} and status = 'queued' order by queued_at, created_at limit 6`;
  const ready = await sql<{ token_no: number }[]>`
    select token_no from orders where kiosk_id = ${kiosk.id} and status = 'printed'
      and printed_at > now() - interval '10 minutes' order by printed_at desc limit 4`;
  const origin = new URL(req.url).origin;
  const proof = presenceProof(kiosk.code);
  return json({
    kiosk: await publicKiosk(kiosk),
    orderUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? origin}/k/${kiosk.code}?p=${proof}`,
    nowPrinting: printing ? { token: printing.token_no, printed: printing.printed_sheets, sheets: printing.sheets } : null,
    upNext: next.map((r) => r.token_no),
    ready: ready.map((r) => r.token_no),
  });
});
