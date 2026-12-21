import { handle, json, readJson } from '@/lib/http';
import { requireKiosk } from '@/lib/kiosks';
import { createOrder } from '@/lib/orders';

export const POST = handle(async (req: Request) => {
  const body = await readJson<{ kioskCode: string; fileName: string; fileBytes: number; fileMime: string; presence?: string }>(req);
  const kiosk = await requireKiosk(String(body.kioskCode ?? ''));
  const result = await createOrder({
    kiosk,
    fileName: String(body.fileName ?? ''),
    fileBytes: Number(body.fileBytes),
    fileMime: String(body.fileMime ?? ''),
    presence: body.presence ?? null,
  });
  return json(result, 201);
});
