import { handle, json } from '@/lib/http';
import { publicKiosk, requireKiosk } from '@/lib/kiosks';

export const dynamic = 'force-dynamic';

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ code: string }> }) => {
  const { code } = await ctx.params;
  return json(await publicKiosk(await requireKiosk(code)));
});
