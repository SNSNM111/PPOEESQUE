import { API } from './config';

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(code: string, status: number, data: Record<string, unknown> = {}) {
    super(code);
    this.status = status;
    this.data = data;
  }
}

/** Calls the finder server, the same one the website uses. */
export async function call<T>(path: string, body: object, token: string): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body || {})
    });
  } catch {
    throw new ApiError('network', 0);
  }
  let data: Record<string, unknown> = {};
  try { data = await r.json(); } catch { /* not JSON */ }
  if (!r.ok) throw new ApiError(String(data.error || 'http'), r.status, data);
  return data as T;
}

/** Calls the server without a sign-in: the trending items and the sellers' sign-up. */
export async function open<T>(path: string, body?: object): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  } catch {
    throw new ApiError('network', 0);
  }
  let data: Record<string, unknown> = {};
  try { data = await r.json(); } catch { /* not JSON */ }
  if (!r.ok) throw new ApiError(String(data.error || 'http'), r.status, data);
  return data as T;
}

/** What to tell the shopper, in the website's words. */
export function message(e: unknown): string {
  const err = e as ApiError;
  const code = err && err.message;
  if (err && err.status === 0) return "Couldn't connect. Check your connection and try again.";
  if (code === 'session' || code === 'login') return 'Please sign in again.';
  if (code === 'slow_down') return "You're searching very fast. Wait a few minutes, then try again.";
  if (code === 'busy') return 'Our photo reader is busy right now. Try again in a minute.';
  if (code === 'refused') return "We can't search with this photo. Try a different one.";
  if (code === 'paused') return 'Photo search is taking a break for now. Please check back soon. Your saved finds are still here.';
  if (code === 'image') return "This photo couldn't be read. Try a different one.";
  return 'Something went wrong. Try again.';
}
