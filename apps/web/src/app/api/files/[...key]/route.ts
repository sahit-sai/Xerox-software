import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fail } from '@/lib/http';
import { env, storageMode } from '@/lib/env';
import { verifyLocalFileUrl, writeLocalUpload } from '@/lib/storage';
import { MAX_FILE_BYTES } from '@/lib/documents';

/** Local-disk storage, used only when Supabase Storage is not configured. */
type Ctx = { params: Promise<{ key: string[] }> };

async function check(req: Request, ctx: Ctx, op: 'get' | 'put') {
  if (storageMode() !== 'local') return { error: fail(404, 'Not found') };
  const key = (await ctx.params).key.join('/');
  const u = new URL(req.url);
  if (u.searchParams.get('op') !== op || !verifyLocalFileUrl(key, op, u.searchParams.get('exp'), u.searchParams.get('sig')))
    return { error: fail(403, 'This link has expired') };
  return { key };
}

export async function PUT(req: Request, ctx: Ctx) {
  const c = await check(req, ctx, 'put');
  if ('error' in c) return c.error;
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > MAX_FILE_BYTES) return fail(413, 'Files can be up to 25 MB.');
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length > MAX_FILE_BYTES) return fail(413, 'Files can be up to 25 MB.');
  await writeLocalUpload(c.key, buf);
  return new Response(null, { status: 200 });
}

export async function GET(req: Request, ctx: Ctx) {
  const c = await check(req, ctx, 'get');
  if ('error' in c) return c.error;
  try {
    const data = await fs.readFile(path.resolve(process.cwd(), env.localStorageDir, c.key));
    return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } });
  } catch {
    return fail(404, 'File not found');
  }
}
