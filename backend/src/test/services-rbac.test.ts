import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '../middleware/errorHandler.ts';
import { adminRepository } from '../models/admins/adminRepository.ts';
import { adminService } from '../models/admins/adminService.ts';
import { notificationRepository } from '../models/notifications/notificationRepository.ts';
import { pharmacyRepository } from '../models/pharmacies/pharmacyRepository.ts';
import { pharmacyService } from '../models/pharmacies/pharmacyService.ts';
import { pharmacyHourRepository } from '../models/pharmacy_hours/pharmacyHourRepository.ts';
import { pharmacyManagerRepository } from '../models/pharmacy_managers/pharmacyManagerRepository.ts';
import { reservationRepository } from '../models/reservations/reservationRepository.ts';
import { reservationService } from '../models/reservations/reservationService.ts';
import { userRepository } from '../models/users/userRepository.ts';
import { userService } from '../models/users/userService.ts';
import { hashPassword, verifySessionJwt } from '../utils/crypto.ts';

test('userService.registerCustomer creates user and rejects duplicate emails across roles', async (t) => {
  t.mock.method(userRepository, 'findByEmail', async () => null);
  t.mock.method(pharmacyManagerRepository, 'findByEmail', async () => null);
  t.mock.method(adminRepository, 'findByEmail', async () => null);
  t.mock.method(userRepository, 'create', async (data: Record<string, unknown>) => ({
    id: 101,
    email: String(data['email']),
    passwordHash: String(data['passwordHash']),
    fullName: String(data['fullName']),
    phone: (data['phone'] as string | null) ?? null,
    address: null,
    city: 'Beirut',
    firebaseUid: null,
    isActive: true,
    createdAt: new Date(),
  }));

  const created = await userService.registerCustomer({
    email: '  Suhaila@PharmaFind.LB ',
    password: 'StrongPassword123',
    fullName: 'Suhaila Mansour',
    city: 'Beirut',
  });

  assert.equal(created.user.id, 101);
  assert.equal(created.user.email, 'suhaila@pharmafind.lb');
  assert.equal(created.user.role, 'CUSTOMER');
  const claims = verifySessionJwt(created.token);
  assert.equal(claims?.sub, 101);
  assert.equal(claims?.role, 'CUSTOMER');

  // Duplicate check when manager already uses the email
  t.mock.method(pharmacyManagerRepository, 'findByEmail', async () => ({
    id: 5,
    email: 'suhaila@pharmafind.lb',
  }));
  await assert.rejects(
    () =>
      userService.registerCustomer({
        email: 'suhaila@pharmafind.lb',
        password: 'StrongPassword123',
        fullName: 'Duplicate User',
      }),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );
});

test('userService.login validates credentials and blocks deactivated accounts', async (t) => {
  const passwordHash = hashPassword('CorrectPass123');
  t.mock.method(adminRepository, 'findByEmail', async () => null);
  t.mock.method(pharmacyManagerRepository, 'findByEmail', async () => null);
  t.mock.method(userRepository, 'findByEmail', async () => ({
    id: 12,
    email: 'jawad@pharmafind.lb',
    passwordHash,
    fullName: 'Jawad',
    phone: null,
    address: null,
    city: 'Saida',
    firebaseUid: null,
    isActive: true,
    createdAt: new Date(),
  }));

  const ok = await userService.login({ email: 'jawad@pharmafind.lb', password: 'CorrectPass123' });
  assert.equal(ok.user.id, 12);
  assert.equal(ok.user.role, 'CUSTOMER');

  await assert.rejects(
    () => userService.login({ email: 'jawad@pharmafind.lb', password: 'WrongPassword' }),
    (err: unknown) => err instanceof AppError && err.status === 401,
  );

  t.mock.method(userRepository, 'findByEmail', async () => ({
    id: 12,
    email: 'jawad@pharmafind.lb',
    passwordHash,
    fullName: 'Jawad',
    phone: null,
    address: null,
    city: 'Saida',
    firebaseUid: null,
    isActive: false,
    createdAt: new Date(),
  }));

  await assert.rejects(
    () => userService.login({ email: 'jawad@pharmafind.lb', password: 'CorrectPass123' }),
    (err: unknown) => err instanceof AppError && err.status === 403,
  );
});

test('pharmacyService enforces manager ownership, visibility rules, and moderation notifications', async (t) => {
  const pendingPharmacy = {
    id: 77,
    managerId: 9,
    name: 'Hamra Care',
    licenseNumber: 'PH-77',
    phone: '+961 1 300 400',
    email: null,
    governorate: 'Beirut',
    city: 'Beirut',
    address: 'Hamra Main Street',
    latitude: 33.8969,
    longitude: 35.4819,
    approvalStatus: 'PENDING',
    isActive: true,
    rejectionReason: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: new Date(),
  };

  t.mock.method(pharmacyRepository, 'findById', async () => pendingPharmacy);
  t.mock.method(pharmacyHourRepository, 'listByPharmacyId', async () => []);

  // Public customer cannot view unapproved pharmacy
  await assert.rejects(
    () => pharmacyService.getPharmacyById(77),
    (err: unknown) => err instanceof AppError && err.status === 404,
  );

  // Owning manager can view unapproved pharmacy
  const ownedView = await pharmacyService.getPharmacyById(77, {
    id: 9,
    role: 'PHARMACY_MANAGER',
    email: 'mgr@lb.com',
    fullName: 'Mgr',
    isActive: true,
  });
  assert.equal(ownedView.id, 77);

  // Different manager cannot modify another manager's pharmacy
  await assert.rejects(
    () => pharmacyService.updatePharmacy(77, 999, { phone: '+961 1 000 000' }),
    (err: unknown) => err instanceof AppError && err.status === 403,
  );

  // Admin approval updates status and dispatches manager notification
  const notificationsSent: Array<Record<string, unknown>> = [];
  t.mock.method(pharmacyRepository, 'updateModerationStatus', async (_id: number, patch: Record<string, unknown>) => ({
    ...pendingPharmacy,
    ...patch,
  }));
  t.mock.method(notificationRepository, 'insert', async (input: Record<string, unknown>) => {
    notificationsSent.push(input);
  });

  const approved = await pharmacyService.approvePharmacy(77, 1);
  assert.equal(approved?.approvalStatus, 'APPROVED');
  assert.equal(notificationsSent.length, 1);
  assert.equal(notificationsSent[0]?.['recipientRole'], 'PHARMACY_MANAGER');
  assert.equal(notificationsSent[0]?.['recipientId'], 9);
  assert.equal(notificationsSent[0]?.['type'], 'PHARMACY_APPROVED');
});

test('reservationService isolates reservations across customers and unrelated managers', async (t) => {
  const sampleReservation = {
    id: 300,
    reservationCode: 'PF-ABCD-123456',
    userId: 50,
    pharmacyId: 10,
    status: 'PENDING',
    customerNotes: null,
    rejectionReason: null,
    expiresAt: new Date(Date.now() + 3600_000),
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  t.mock.method(reservationRepository, 'findById', async () => sampleReservation);
  t.mock.method(reservationRepository, 'findPharmacyById', async () => ({
    id: 10,
    managerId: 88,
  }));
  t.mock.method(reservationRepository, 'hydrateReservations', async (rows: unknown[]) => rows);

  // Another customer is denied
  await assert.rejects(
    () =>
      reservationService.getReservationById(300, {
        id: 51,
        role: 'CUSTOMER',
        email: 'other@lb.com',
        fullName: 'Other Customer',
        isActive: true,
      }),
    (err: unknown) => err instanceof AppError && err.status === 403,
  );

  // Another pharmacy manager is denied
  await assert.rejects(
    () =>
      reservationService.getReservationById(300, {
        id: 89,
        role: 'PHARMACY_MANAGER',
        email: 'other-mgr@lb.com',
        fullName: 'Other Manager',
        isActive: true,
      }),
    (err: unknown) => err instanceof AppError && err.status === 403,
  );

  // Owning customer succeeds
  const customerView = await reservationService.getReservationById(300, {
    id: 50,
    role: 'CUSTOMER',
    email: 'owner@lb.com',
    fullName: 'Owner Customer',
    isActive: true,
  });
  assert.equal((customerView as { id: number }).id, 300);

  // Assigned pharmacy manager succeeds
  const managerView = await reservationService.getReservationById(300, {
    id: 88,
    role: 'PHARMACY_MANAGER',
    email: 'mgr@lb.com',
    fullName: 'Assigned Manager',
    isActive: true,
  });
  assert.equal((managerView as { id: number }).id, 300);
});

test('adminService rejects unsupported roles when toggling account status and blocks duplicate admin bootstrap', async (t) => {
  await assert.rejects(
    () => adminService.toggleAccountStatus('ADMIN', 1, false),
    (err: unknown) => err instanceof AppError && err.status === 400,
  );

  t.mock.method(adminRepository, 'listAll', async () => [
    { id: 1, email: 'admin@pharmafind.lb', passwordHash: 'salt:hash', fullName: 'Admin', isActive: true },
  ]);

  await assert.rejects(
    () =>
      adminService.bootstrapAdmin({
        email: 'second@pharmafind.lb',
        fullName: 'Second Admin',
        password: 'Password123',
      }),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );
});
