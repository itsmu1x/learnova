import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import { signAccessToken } from '@learnova/auth';
import { demoReadOnly, maskEmail, redactForDemo } from './demo-readonly.js';

function run(method: string, path: string, roles: string[]) {
  const token = signAccessToken({ sub: 'u1', email: 'admin@learnova.dev', roles, perms: '0' });
  const req = { method, path, headers: { authorization: `Bearer ${token}` }, cookies: {} } as unknown as Request;
  let sent: unknown;
  const res = { json: (b: unknown) => ((sent = b), res) } as unknown as Response;
  let error: unknown = 'not called';
  demoReadOnly(req, res, ((e?: unknown) => (error = e)) as NextFunction);
  return { error, json: (b: unknown) => (res.json(b), sent) };
}

test('demo accounts cannot write anything', () => {
  for (const [method, path] of [
    ['POST', '/api/v1/courses'],
    ['PATCH', '/api/v1/users/me'],
    ['DELETE', '/api/v1/sections/x'],
    ['PUT', '/api/v1/users/x/roles'],
    ['POST', '/api/v1/payments/x/refund'],
  ]) {
    const { error } = run(method!, path!, ['admin', 'demo']);
    assert.equal((error as { statusCode?: number })?.statusCode, 403, `${method} ${path} should be blocked`);
  }
});

test('demo accounts can read and sign in/out', () => {
  assert.equal(run('GET', '/api/v1/users', ['admin', 'demo']).error, undefined);
  assert.equal(run('POST', '/api/v1/auth/logout', ['admin', 'demo']).error, undefined);
  assert.equal(run('POST', '/api/v1/auth/refresh', ['instructor', 'demo']).error, undefined);
});

test('normal accounts are untouched', () => {
  const r = run('DELETE', '/api/v1/courses/x', ['admin']);
  assert.equal(r.error, undefined);
  assert.deepEqual(r.json({ email: 'x@y.com' }), { email: 'x@y.com' });
});

test('demo responses hide other people’s personal data', () => {
  const r = run('GET', '/api/v1/audit', ['admin', 'demo']);
  const out = r.json({
    items: [{ actor: { email: 'real.person@gmail.com', name: 'Real' }, ipAddress: '1.2.3.4', userAgent: 'UA' }],
    me: { email: 'admin@learnova.dev' },
  });
  assert.deepEqual(out, {
    items: [{ actor: { email: 'r•••@gmail.com', name: 'Real' }, ipAddress: null, userAgent: null }],
    me: { email: 'admin@learnova.dev' },
  });
  assert.equal(maskEmail('a@b.co'), 'a•••@b.co');
  assert.equal(redactForDemo(null, 'x'), null);
});
