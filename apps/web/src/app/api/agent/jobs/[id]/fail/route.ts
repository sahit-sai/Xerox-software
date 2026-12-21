import { handle, json, readJson } from '@/lib/http';
import { authenticateAgent } from '@/lib/agent-auth';
import { reportFailure } from '@/lib/orders';

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const kiosk = await authenticateAgent(req);
  const b = await readJson<{ reason?: string; printedSheets?: number; printerState?: string }>(req);
  return json(await reportFailure(kiosk, (await ctx.params).id, { reason: String(b.reason ?? ''), printedSheets: b.printedSheets, printerState: b.printerState }));
});
