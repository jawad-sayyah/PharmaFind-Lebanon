import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { AppError, errorHandler, notFoundHandler } from '../middleware/errorHandler.ts';
import { adminRepository } from '../models/admins/adminRepository.ts';
import { inventoryLogService } from '../models/inventory_logs/inventoryLogService.ts';
import { medicineRepository } from '../models/medicines/medicineRepository.ts';
import { medicineService } from '../models/medicines/medicineService.ts';
import { pharmacyRepository } from '../models/pharmacies/pharmacyRepository.ts';
import { pharmacyHourService } from '../models/pharmacy_hours/pharmacyHourService.ts';
import { pharmacyInventoryRepository } from '../models/pharmacy_inventory/pharmacyInventoryRepository.ts';
import { pharmacyInventoryService } from '../models/pharmacy_inventory/pharmacyInventoryService.ts';
import { pharmacyManagerRepository } from '../models/pharmacy_managers/pharmacyManagerRepository.ts';
import { prescriptionDocumentRepository } from '../models/prescription_documents/prescriptionDocumentRepository.ts';
import { prescriptionDocumentService } from '../models/prescription_documents/prescriptionDocumentService.ts';
import { reservationItemService } from '../models/reservation_items/reservationItemService.ts';
import { reservationRepository } from '../models/reservations/reservationRepository.ts';
import { userRepository } from '../models/users/userRepository.ts';
import { userService } from '../models/users/userService.ts';
import apiRouter from '../routes/index.ts';
import { hashPassword, signSessionJwt } from '../utils/crypto.ts';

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
    throw new Error('Failed to bind test server');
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

test('registration rejects ADMIN role with 403 and unknown roles with 400', async () => {
  await withTestServer(async (baseUrl) => {
    const adminRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'ADMIN',
        email: 'bad@pharmafind.lb',
        password: 'Password123',
        fullName: 'Bad Actor',
      }),
    });
    assert.equal(adminRes.status, 403);

    const unknownRoleRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'SUPERADMIN',
        email: 'bad2@pharmafind.lb',
        password: 'Password123',
        fullName: 'Bad Role',
      }),
    });
    assert.equal(unknownRoleRes.status, 400);
    assert.deepEqual(await unknownRoleRes.json(), { error: 'Unsupported account role' });
  });
});

test('CSRF protection rejects mismatched Origin even when X-Requested-With is present', async () => {
  const token = signSessionJwt({ sub: 10, role: 'CUSTOMER', email: 'c@pharmafind.lb' });

  await withTestServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/reservations/1/cancel`, {
      method: 'POST',
      headers: {
        Cookie: `pf_session=${encodeURIComponent(token)}`,
        Origin: 'https://attacker.example.com',
        'X-Requested-With': 'PharmaFind-SPA',
      },
    });
    assert.equal(res.status, 403);
    assert.deepEqual(await res.json(), { error: 'Invalid request origin' });
  });
});

test('deactivated account JWT is immediately blocked with 403 on protected routes', async (t) => {
  t.mock.method(userRepository, 'findById', async () => ({
    id: 44,
    email: 'disabled@pharmafind.lb',
    passwordHash: 'salt:hash',
    fullName: 'Disabled User',
    phone: null,
    address: null,
    city: 'Beirut',
    isActive: false,
    createdAt: new Date(),
  }));

  const token = signSessionJwt({ sub: 44, role: 'CUSTOMER', email: 'disabled@pharmafind.lb' });

  await withTestServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 403);
  });
});

test('RBAC matrix enforces strict role separation across API endpoints', async (t) => {
  t.mock.method(userRepository, 'findById', async (id: number) =>
    id === 10
      ? {
          id: 10,
          email: 'cust@pharmafind.lb',
          passwordHash: 's:h',
          fullName: 'Customer',
          phone: null,
          address: null,
          city: 'Beirut',
          isActive: true,
          createdAt: new Date(),
        }
      : null,
  );
  t.mock.method(pharmacyManagerRepository, 'findById', async (id: number) =>
    id === 20
      ? {
          id: 20,
          email: 'mgr@pharmafind.lb',
          passwordHash: 's:h',
          fullName: 'Manager',
          phone: '+961 1 111 222',
          licenseNumber: 'OPL-100',
          isActive: true,
          createdAt: new Date(),
        }
      : null,
  );
  t.mock.method(adminRepository, 'findById', async (id: number) =>
    id === 30
      ? {
          id: 30,
          email: 'admin@pharmafind.lb',
          passwordHash: 's:h',
          fullName: 'Admin',
          isActive: true,
          createdAt: new Date(),
        }
      : null,
  );

  const customerJwt = signSessionJwt({ sub: 10, role: 'CUSTOMER', email: 'cust@pharmafind.lb' });
  const managerJwt = signSessionJwt({
    sub: 20,
    role: 'PHARMACY_MANAGER',
    email: 'mgr@pharmafind.lb',
  });
  const adminJwt = signSessionJwt({ sub: 30, role: 'ADMIN', email: 'admin@pharmafind.lb' });

  await withTestServer(async (baseUrl) => {
    const cases: Array<{ method: string; path: string; token: string; expected: number }> = [
      // Customer blocked from manager & admin routes
      { method: 'GET', path: '/api/inventory', token: customerJwt, expected: 403 },
      { method: 'GET', path: '/api/inventory-logs', token: customerJwt, expected: 403 },
      { method: 'POST', path: '/api/prescriptions/1/review', token: customerJwt, expected: 403 },
      { method: 'POST', path: '/api/reservations/1/confirm', token: customerJwt, expected: 403 },
      { method: 'GET', path: '/api/admin/users', token: customerJwt, expected: 403 },
      { method: 'GET', path: '/api/admin/reports', token: customerJwt, expected: 403 },
      // Manager blocked from customer-only & admin routes
      { method: 'GET', path: '/api/users/profile', token: managerJwt, expected: 403 },
      { method: 'POST', path: '/api/reservations', token: managerJwt, expected: 403 },
      { method: 'POST', path: '/api/reservations/1/cancel', token: managerJwt, expected: 403 },
      { method: 'POST', path: '/api/prescriptions/upload', token: managerJwt, expected: 403 },
      { method: 'POST', path: '/api/medicines', token: managerJwt, expected: 403 },
      { method: 'GET', path: '/api/admin/pharmacies', token: managerJwt, expected: 403 },
      // Admin blocked from manager-only fulfillment & customer-only upload
      { method: 'POST', path: '/api/reservations/1/confirm', token: adminJwt, expected: 403 },
      { method: 'POST', path: '/api/reservations/1/pickup', token: adminJwt, expected: 403 },
      { method: 'POST', path: '/api/prescriptions/upload', token: adminJwt, expected: 403 },
      // Invalid query param validation for pharmacyId
      { method: 'GET', path: '/api/inventory?pharmacyId=abc', token: managerJwt, expected: 400 },
      { method: 'GET', path: '/api/inventory-logs?pharmacyId=-2', token: managerJwt, expected: 400 },
    ];

    for (const c of cases) {
      const res = await fetch(`${baseUrl}${c.path}`, {
        method: c.method,
        headers: {
          Authorization: `Bearer ${c.token}`,
          'Content-Type': 'application/json',
        },
        ...(c.method === 'POST' ? { body: JSON.stringify({}) } : {}),
      });
      assert.equal(
        res.status,
        c.expected,
        `Expected ${c.expected} for ${c.method} ${c.path}, got ${res.status}`,
      );
    }
  });
});

test('medicineService hides inactive medicines from non-admin callers', async (t) => {
  t.mock.method(medicineRepository, 'findWithCategoryById', async () => ({
    id: 99,
    categoryId: 1,
    categoryName: 'Antibiotics',
    brandName: 'Archived Med',
    genericName: 'Archived',
    strength: '500 mg',
    dosageForm: 'Tablet',
    manufacturer: 'Lab',
    description: null,
    documentRequirement: 'NONE',
    isActive: false,
  }));
  t.mock.method(medicineRepository, 'listApprovedOffersForMedicine', async () => []);

  await assert.rejects(
    () => medicineService.getMedicineDetail(99),
    (err: unknown) => err instanceof AppError && err.status === 404,
  );
  await assert.rejects(
    () =>
      medicineService.getMedicineDetail(99, {
        id: 1,
        role: 'CUSTOMER',
        email: 'c@lb.com',
        fullName: 'Cust',
        isActive: true,
      }),
    (err: unknown) => err instanceof AppError && err.status === 404,
  );

  const adminView = await medicineService.getMedicineDetail(99, {
    id: 2,
    role: 'ADMIN',
    email: 'a@lb.com',
    fullName: 'Admin',
    isActive: true,
  });
  assert.equal(adminView.medicine.id, 99);
});

test('cross-tenant ownership checks isolate prescriptions, inventory, logs, hours, and reservation items', async (t) => {
  t.mock.method(prescriptionDocumentRepository, 'findDocumentWithAccessById', async () => ({
    doc: {
      id: 7,
      userId: 50,
      storedFilename: 'missing-file.pdf',
      originalFilename: 'rx.pdf',
      mimeType: 'application/pdf',
    },
    pharmacyManagerId: 80,
  }));

  await assert.rejects(
    () =>
      prescriptionDocumentService.downloadDocument(7, {
        id: 51,
        role: 'CUSTOMER',
        email: 'other@lb.com',
        fullName: 'Other Customer',
        isActive: true,
      }),
    (err: unknown) => err instanceof AppError && err.status === 403,
  );
  await assert.rejects(
    () =>
      prescriptionDocumentService.downloadDocument(7, {
        id: 81,
        role: 'PHARMACY_MANAGER',
        email: 'other-mgr@lb.com',
        fullName: 'Other Manager',
        isActive: true,
      }),
    (err: unknown) => err instanceof AppError && err.status === 403,
  );

  t.mock.method(pharmacyInventoryRepository, 'findById', async () => ({
    id: 12,
    pharmacyId: 5,
  }));
  t.mock.method(pharmacyInventoryRepository, 'findPharmacyById', async () => ({
    id: 5,
    managerId: 80,
  }));

  await assert.rejects(
    () =>
      inventoryLogService.getInventoryItemLogs(12, {
        id: 81,
        role: 'PHARMACY_MANAGER',
        email: 'other-mgr@lb.com',
        fullName: 'Other Manager',
        isActive: true,
      }),
    (err: unknown) => err instanceof AppError && err.status === 403,
  );

  await assert.rejects(
    () =>
      pharmacyInventoryService.addInventoryItem(81, {
        pharmacyId: 5,
        medicineId: 1,
        quantity: 10,
        unitPrice: 5,
        isAvailable: true,
      }),
    (err: unknown) => err instanceof AppError && err.status === 403,
  );

  t.mock.method(pharmacyRepository, 'findById', async () => ({
    id: 5,
    managerId: 80,
  }));

  await assert.rejects(
    () =>
      pharmacyHourService.updateHours(5, 81, [
        { dayOfWeek: 1, openTime: '08:00', closeTime: '20:00', isClosed: false },
      ]),
    (err: unknown) => err instanceof AppError && err.status === 403,
  );

  t.mock.method(reservationRepository, 'findById', async () => ({
    id: 30,
    userId: 50,
    pharmacyId: 5,
  }));

  await assert.rejects(
    () =>
      reservationItemService.listByReservation(30, {
        id: 51,
        role: 'CUSTOMER',
        email: 'other@lb.com',
        fullName: 'Other',
        isActive: true,
      }),
    (err: unknown) => err instanceof AppError && err.status === 403,
  );
  await assert.rejects(
    () =>
      reservationItemService.listByReservation(30, {
        id: 81,
        role: 'PHARMACY_MANAGER',
        email: 'other-mgr@lb.com',
        fullName: 'Other Manager',
        isActive: true,
      }),
    (err: unknown) => err instanceof AppError && err.status === 403,
  );
});

test('ADMIN_PASSCODE login verifies securely and rejects mismatched passcodes', async (t) => {
  const prevPasscode = process.env['ADMIN_PASSCODE'];
  process.env['ADMIN_PASSCODE'] = 'test-passcode-12345';

  t.mock.method(adminRepository, 'findByEmail', async () => ({
    id: 1,
    email: 'admin@pharmafind.lb',
    fullName: 'Platform Admin',
    passwordHash: hashPassword('DifferentStoredHash123'),
    isActive: true,
    createdAt: new Date(),
  }));
  t.mock.method(pharmacyManagerRepository, 'findByEmail', async () => null);
  t.mock.method(userRepository, 'findByEmail', async () => null);

  try {
    const ok = await userService.login({
      email: 'admin@pharmafind.lb',
      password: 'test-passcode-12345',
    });
    assert.equal(ok.user.role, 'ADMIN');

    await assert.rejects(
      () => userService.login({ email: 'admin@pharmafind.lb', password: 'wrong-passcode' }),
      (err: unknown) => err instanceof AppError && err.status === 401,
    );
  } finally {
    if (prevPasscode === undefined) delete process.env['ADMIN_PASSCODE'];
    else process.env['ADMIN_PASSCODE'] = prevPasscode;
  }
});
