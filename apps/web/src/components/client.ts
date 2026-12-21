'use client';

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export async function api<T>(path: string, init: Omit<RequestInit, 'body'> & { key?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (init.key) headers['x-order-key'] = init.key;
  let body = init.body as BodyInit | undefined;
  if (body !== undefined && typeof body !== 'string') {
    body = JSON.stringify(body);
    headers['Content-Type'] = 'application/json';
  }
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers, body, cache: 'no-store' });
  } catch {
    throw new ApiError(0, 'No internet connection. Check your network and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Something went wrong. Please try again.', data.code);
  return data as T;
}

/** Orders started on this phone, so customers can find them again. */
export interface SavedOrder {
  id: string;
  key: string;
  kiosk: string;
  at: number;
}

const STORE = 'printq.orders';

export function savedOrders(): SavedOrder[] {
  try {
    const list = JSON.parse(localStorage.getItem(STORE) ?? '[]') as SavedOrder[];
    const cutoff = Date.now() - 2 * 24 * 3600 * 1000;
    return list.filter((o) => o.at > cutoff);
  } catch {
    return [];
  }
}

export function saveOrder(o: SavedOrder) {
  const list = savedOrders().filter((x) => x.id !== o.id);
  list.unshift(o);
  try {
    localStorage.setItem(STORE, JSON.stringify(list.slice(0, 20)));
  } catch {}
}

export function rupees(paise: number): string {
  const r = paise / 100;
  return '₹' + (Number.isInteger(r) ? r.toString() : r.toFixed(2));
}

/** Upload with progress. fetch() cannot report upload progress, so this uses XHR. */
export function uploadFile(
  target: { url: string; method: string; headers: Record<string, string> },
  file: File,
  onProgress: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(target.method, target.url);
    for (const [k, v] of Object.entries(target.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.send(file);
  });
}
