import { handle, json, readJson } from '@/lib/http';
import { authenticateAgent } from '@/lib/agent-auth';
import { reportProgress } from '@/lib/orders';

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const kiosk = await authenticateAgent(req);
  const b = await readJson<{ submitted?: boolean; printedSheets?: number }>(req);
  return json(await reportProgress(kiosk, (await ctx.params).id, b));
});
