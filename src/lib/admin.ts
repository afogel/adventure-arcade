import { env } from 'cloudflare:workers';
import type { AstroCookies } from 'astro';

const COOKIE = 'backoffice';
const WEEK = 60 * 60 * 24 * 7;

function passcode(): string | null {
  const value: unknown = env.ADMIN_PASSCODE;
  return typeof value === 'string' && value !== '' ? value : null;
}

/** The cookie holds an HMAC keyed by the passcode, so changing the passcode signs everyone out. */
async function sessionValue(secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode('backoffice-session-v1'));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return diff === 0;
}

export function isConfigured(): boolean {
  return passcode() !== null;
}

export async function isAdmin(cookies: AstroCookies): Promise<boolean> {
  const secret = passcode();
  const cookie = cookies.get(COOKIE)?.value;
  if (secret === null || cookie === undefined) return false;
  return sameString(cookie, await sessionValue(secret));
}

export async function signIn(cookies: AstroCookies, attempt: string): Promise<boolean> {
  const secret = passcode();
  // Compare digests rather than the raw strings so length doesn't leak.
  if (secret === null || !sameString(await sessionValue(attempt), await sessionValue(secret))) {
    return false;
  }
  cookies.set(COOKIE, await sessionValue(secret), {
    path: '/',
    httpOnly: true,
    secure: import.meta.env.PROD,
    sameSite: 'lax',
    maxAge: WEEK,
  });
  return true;
}

export function signOut(cookies: AstroCookies): void {
  cookies.delete(COOKIE, { path: '/' });
}
