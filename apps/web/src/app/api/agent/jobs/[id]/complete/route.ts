import { handle, json } from '@/lib/http';
import { authenticateAgent } from '@/lib/agent-auth';
import { reportComplete } from '@/lib/orders';

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const kiosk = await authenticateAgent(req);
  return json(await reportComplete(kiosk, (await ctx.params).id));
});
