import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { errorHandler, notFoundHandler } from '../middleware/errorHandler.ts';
import { adminRepository } from '../models/admins/adminRepository.ts';
import { pharmacyManagerRepository } from '../models/pharmacy_managers/pharmacyManagerRepository.ts';
import { userRepository } from '../models/users/userRepository.ts';
import apiRouter from '../routes/index.ts';
import { signSessionJwt } from '../utils/crypto.ts';

async function withTestServer(fn: (baseUrl: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.use('/api', apiRouter);
  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    server.close();
    throw new Error('Failed to bind ephemeral test port');
  }

  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

test('GET /api/health, /api/docs.json, /api/docs, and 404 fallback respond correctly', async () => {
  await withTestServer(async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { ok: true, service: 'PharmaFind Lebanon' });

    const docsJsonRes = await fetch(`${baseUrl}/api/docs.json`);
    assert.equal(docsJsonRes.status, 200);
    const spec = (await docsJsonRes.json()) as {
      openapi: string;
      info: { title: string };
      paths: Record<string, unknown>;
    };
    assert.equal(spec.openapi, '3.0.3');
    assert.equal(spec.info.title, 'PharmaFind Lebanon REST API');
    assert.ok(spec.paths['/auth/login']);
    assert.ok(spec.paths['/medicines']);
    assert.ok(spec.paths['/reservations']);

    const docsHtmlRes = await fetch(`${baseUrl}/api/docs`);
    assert.equal(docsHtmlRes.status, 200);
    assert.match(docsHtmlRes.headers.get('content-type') ?? '', /text\/html/);
    const html = await docsHtmlRes.text();
    assert.match(html, /PharmaFind Lebanon/);

    const notFoundRes = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(notFoundRes.status, 404);
    assert.deepEqual(await notFoundRes.json(), { error: 'API endpoint not found' });
  });
});

test('auth session, logout, input validation, and admin self-registration protection work via Express router', async () => {
  await withTestServer(async (baseUrl) => {
    const sessionRes = await fetch(`${baseUrl}/api/auth/session`);
    assert.equal(sessionRes.status, 200);
    assert.deepEqual(await sessionRes.json(), { user: null });

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST' });
    assert.equal(logoutRes.status, 200);
    assert.deepEqual(await logoutRes.json(), { ok: true });

    const adminRegisterRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'ADMIN',
        email: 'hacker@pharmafind.lb',
        password: 'Password123',
        fullName: 'Unauthorized Admin',
      }),
    });
    assert.equal(adminRegisterRes.status, 403);

    const invalidLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: '' }),
    });
    assert.equal(invalidLoginRes.status, 400);
  });
});

test('protected endpoints reject unauthenticated callers with 401 and enforce cookie origin CSRF checks', async () => {
  await withTestServer(async (baseUrl) => {
    const protectedEndpoints: Array<{ method: string; path: string }> = [
      { method: 'GET', path: '/api/auth/me' },
      { method: 'GET', path: '/api/users/profile' },
      { method: 'GET', path: '/api/pharmacy-managers/profile' },
      { method: 'GET', path: '/api/reservations' },
      { method: 'POST', path: '/api/reservations' },
      { method: 'GET', path: '/api/inventory' },
      { method: 'GET', path: '/api/notifications' },
      { method: 'GET', path: '/api/admin/users' },
      { method: 'GET', path: '/api/admin/pharmacies' },
      { method: 'GET', path: '/api/admin/reports' },
    ];

    for (const ep of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${ep.path}`, { method: ep.method });
      assert.equal(res.status, 401, `Expected 401 for ${ep.method} ${ep.path}, got ${res.status}`);
    }

    // Cookie-authenticated POST from a mismatched Origin is blocked with 403
    const token = signSessionJwt({ sub: 1, role: 'CUSTOMER', email: 'c@pharmafind.lb' });
    const csrfRes = await fetch(`${baseUrl}/api/reservations/1/cancel`, {
      method: 'POST',
      headers: {
        Cookie: `pf_session=${encodeURIComponent(token)}`,
        Origin: 'https://evil.example.com',
      },
    });
    assert.equal(csrfRes.status, 403);
    assert.deepEqual(await csrfRes.json(), { error: 'Invalid request origin' });
  });
});

test('authenticated Bearer JWT enforces role-based access control and parameter validation across endpoints', async (t) => {
  t.mock.method(userRepository, 'findById', async (id: number) =>
    id === 21
      ? {
          id: 21,
          email: 'customer@pharmafind.lb',
          passwordHash: 'salt:hash',
          fullName: 'Layla Customer',
          phone: '+961 3 111 222',
          address: 'Hamra',
          city: 'Beirut',
          firebaseUid: null,
          isActive: true,
          createdAt: new Date(),
        }
      : null,
  );
  t.mock.method(pharmacyManagerRepository, 'findById', async (id: number) =>
    id === 31
      ? {
          id: 31,
          email: 'manager@pharmafind.lb',
          passwordHash: 'salt:hash',
          fullName: 'Dr. Rami',
          phone: '+961 1 222 333',
          licenseNumber: 'OPL-1234',
          firebaseUid: null,
          isActive: true,
          createdAt: new Date(),
        }
      : null,
  );
  t.mock.method(pharmacyManagerRepository, 'findOwnedPharmacies', async () => []);
  t.mock.method(adminRepository, 'findById', async () => null);

  const customerJwt = signSessionJwt({
    sub: 21,
    role: 'CUSTOMER',
    email: 'customer@pharmafind.lb',
  });
  const managerJwt = signSessionJwt({
    sub: 31,
    role: 'PHARMACY_MANAGER',
    email: 'manager@pharmafind.lb',
  });

  await withTestServer(async (baseUrl) => {
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${customerJwt}` },
    });
    assert.equal(meRes.status, 200);
    const meBody = (await meRes.json()) as { user: { id: number; role: string; email: string } };
    assert.equal(meBody.user.id, 21);
    assert.equal(meBody.user.role, 'CUSTOMER');

    // Customer cannot access admin or manager endpoints
    const custAdminRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${customerJwt}` },
    });
    assert.equal(custAdminRes.status, 403);

    const custCreatePharmRes = await fetch(`${baseUrl}/api/pharmacies`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${customerJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    assert.equal(custCreatePharmRes.status, 403);

    // Manager cannot access customer-only reservation creation or admin reports
    const mgrAdminRes = await fetch(`${baseUrl}/api/admin/reports`, {
      headers: { Authorization: `Bearer ${managerJwt}` },
    });
    assert.equal(mgrAdminRes.status, 403);

    const mgrProfileRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${managerJwt}` },
    });
    assert.equal(mgrProfileRes.status, 200);
    const mgrBody = (await mgrProfileRes.json()) as { user: { id: number; role: string } };
    assert.equal(mgrBody.user.id, 31);
    assert.equal(mgrBody.user.role, 'PHARMACY_MANAGER');

    // Invalid ID parameter returns 400
    const badMedIdRes = await fetch(`${baseUrl}/api/medicines/invalid-id`);
    assert.equal(badMedIdRes.status, 400);
    assert.deepEqual(await badMedIdRes.json(), { error: 'Invalid medicine ID' });
  });
});
