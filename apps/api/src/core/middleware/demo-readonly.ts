import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '@learnova/auth';
import { APP, TOKENS } from '@learnova/config';
import { ForbiddenError } from '@learnova/shared';

/** Role slug that turns an account into a public, look-but-don't-touch demo login. */
export const DEMO_ROLE = 'demo';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
// Demo users still need to sign in and out.
const ALLOWED_WRITES = ['/auth/login', '/auth/logout', '/auth/refresh'].map((p) => `${APP.API_PREFIX}${p}`);
// Demo passwords are public, so hide other people's personal data from these sessions.
const HIDDEN_FIELDS = new Set(['ipAddress', 'userAgent', 'certificateUrl', 'certificateFileName']);

function demoUser(req: Request): { email: string } | null {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ')
    ? header.slice(7)
    : (req.cookies as Record<string, string> | undefined)?.[TOKENS.ACCESS_COOKIE];
  if (!token) return null;
  try {
    const payload = verifyAccessToken(token);
    return payload.roles.includes(DEMO_ROLE) ? { email: payload.email } : null;
  } catch {
    return null; // invalid tokens are rejected later by `authenticate`
  }
}

export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}•••@${domain}`;
}

/** Deep-copies a JSON value, masking emails (except the viewer's own) and dropping private fields. */
export function redactForDemo(value: unknown, ownEmail: string): unknown {
  if (Array.isArray(value)) return value.map((v) => redactForDemo(v, ownEmail));
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (HIDDEN_FIELDS.has(key)) out[key] = null;
    else if (key === 'email' && typeof v === 'string' && v !== ownEmail) out[key] = maskEmail(v);
    else out[key] = redactForDemo(v, ownEmail);
  }
  return out;
}

/**
 * Demo accounts (role `demo`) can open every page their other roles allow, but every
 * write is refused here, before any route runs, so no endpoint can be missed.
 */
export function demoReadOnly(req: Request, res: Response, next: NextFunction): void {
  const demo = demoUser(req);
  if (!demo) return next();

  if (!SAFE_METHODS.has(req.method) && !ALLOWED_WRITES.includes(req.path)) {
    return next(new ForbiddenError('This is a view-only demo account. Saving, deleting and uploading are turned off.'));
  }

  const json = res.json.bind(res);
  res.json = (body: unknown) => json(redactForDemo(body, demo.email));
  next();
}
