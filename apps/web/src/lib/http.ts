import 'server-only';
import { NextResponse } from 'next/server';
import { NotConfiguredError } from './db';

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function fail(status: number, message: string, code?: string) {
  return json({ error: message, code }, status);
}

/** Wrap a route handler so thrown HttpErrors become clean JSON responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.message, e.code);
      if (e instanceof NotConfiguredError) return fail(503, 'PrintQ is not set up yet. Please try again later.', 'not_configured');
      console.error(e);
      return fail(500, 'Something went wrong on our side. Please try again.');
    }
  };
}

export async function readJson<T = any>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, 'Invalid request body');
  }
}
