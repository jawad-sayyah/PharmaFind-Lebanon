import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import {
  extractRequestToken,
  requireRole,
  SESSION_COOKIE_NAME,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  AppError,
  asyncHandler,
  errorHandler,
  notFoundHandler,
} from '../middleware/errorHandler.ts';
import {
  parsePositiveIntId,
  validateBody,
  validatePositiveIntParam,
} from '../middleware/validate.ts';
import { adminBootstrapSchema } from '../models/admins/adminController.ts';
import { medicineSchema } from '../models/medicines/medicineController.ts';
import { createPharmacySchema } from '../models/pharmacies/pharmacyController.ts';
import { hoursArraySchema } from '../models/pharmacy_hours/pharmacyHourController.ts';
import { addInventorySchema } from '../models/pharmacy_inventory/pharmacyInventoryController.ts';
import { reviewPrescriptionSchema } from '../models/prescription_documents/prescriptionDocumentController.ts';
import { loginSchema, registerCustomerSchema } from '../models/users/userController.ts';

function createMockResponse() {
  const res: {
    statusCode: number;
    body: unknown;
    status: (code: number) => Response;
    json: (payload: unknown) => Response;
  } = {
    statusCode: 200,
    body: undefined,
    status(code: number) {
      this.statusCode = code;
      return this as unknown as Response;
    },
    json(payload: unknown) {
      this.body = payload;
      return this as unknown as Response;
    },
  };
  return res;
}

test('extractRequestToken prioritizes Bearer header and falls back to pf_session cookie', () => {
  const bearerReq = {
    headers: {
      authorization: 'Bearer token-from-header',
      cookie: `${SESSION_COOKIE_NAME}=token-from-cookie`,
    },
  } as unknown as Request;
  assert.deepEqual(extractRequestToken(bearerReq), {
    token: 'token-from-header',
    fromCookie: false,
  });

  const cookieReq = {
    headers: {
      cookie: `other=123; ${SESSION_COOKIE_NAME}=encoded%20jwt`,
    },
  } as unknown as Request;
  assert.deepEqual(extractRequestToken(cookieReq), {
    token: 'encoded jwt',
    fromCookie: true,
  });

  const emptyReq = { headers: {} } as unknown as Request;
  assert.deepEqual(extractRequestToken(emptyReq), { token: null, fromCookie: false });
});

test('requireRole enforces authentication and role membership', () => {
  const guard = requireRole('ADMIN', 'PHARMACY_MANAGER');

  const unauthRes = createMockResponse();
  let nextCalled = false;
  guard({} as AuthRequest, unauthRes as unknown as Response, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(unauthRes.statusCode, 401);

  const forbiddenRes = createMockResponse();
  guard(
    { actor: { id: 1, role: 'CUSTOMER', email: 'c@lb.com', fullName: 'Cust', isActive: true } } as AuthRequest,
    forbiddenRes as unknown as Response,
    () => {
      nextCalled = true;
    },
  );
  assert.equal(nextCalled, false);
  assert.equal(forbiddenRes.statusCode, 403);

  const allowedRes = createMockResponse();
  guard(
    { actor: { id: 2, role: 'ADMIN', email: 'a@lb.com', fullName: 'Adm', isActive: true } } as AuthRequest,
    allowedRes as unknown as Response,
    () => {
      nextCalled = true;
    },
  );
  assert.equal(nextCalled, true);
});

test('errorHandler, notFoundHandler, and asyncHandler handle AppError and unexpected errors safely', async () => {
  const notFoundRes = createMockResponse();
  notFoundHandler({} as Request, notFoundRes as unknown as Response);
  assert.equal(notFoundRes.statusCode, 404);
  assert.deepEqual(notFoundRes.body, { error: 'API endpoint not found' });

  const appErrRes = createMockResponse();
  errorHandler(new AppError(409, 'Conflict occurred'), {} as Request, appErrRes as unknown as Response, (() => {}) as NextFunction);
  assert.equal(appErrRes.statusCode, 409);
  assert.deepEqual(appErrRes.body, { error: 'Conflict occurred' });

  const unexpectedErrRes = createMockResponse();
  const originalError = console.error;
  console.error = () => {};
  try {
    errorHandler(new Error('DB connection string leak'), {} as Request, unexpectedErrRes as unknown as Response, (() => {}) as NextFunction);
  } finally {
    console.error = originalError;
  }
  assert.equal(unexpectedErrRes.statusCode, 500);
  assert.deepEqual(unexpectedErrRes.body, { error: 'An unexpected server error occurred' });

  let caught: unknown = null;
  const wrapped = asyncHandler(async () => {
    throw new AppError(422, 'Validation failed');
  });
  await new Promise<void>((resolve) => {
    wrapped({} as Request, {} as Response, (err?: unknown) => {
      caught = err;
      resolve();
    });
  });
  assert.ok(caught instanceof AppError);
  assert.equal((caught as AppError).status, 422);
});

test('errorHandler rejects malformed JSON without logging the request body', () => {
  const malformedJsonError = Object.assign(new SyntaxError('Unexpected token'), {
    status: 400,
    type: 'entity.parse.failed',
    body: '{"password":"sensitive"}',
  });
  const res = createMockResponse();
  const logged: unknown[][] = [];
  const originalError = console.error;
  console.error = (...args: unknown[]) => logged.push(args);
  try {
    errorHandler(
      malformedJsonError,
      {} as Request,
      res as unknown as Response,
      (() => {}) as NextFunction,
    );
  } finally {
    console.error = originalError;
  }

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { error: 'Invalid JSON request body' });
  assert.deepEqual(logged, []);
});

test('validateBody, parsePositiveIntId, and validatePositiveIntParam validate inputs cleanly', () => {
  assert.equal(parsePositiveIntId('15'), 15);
  assert.throws(() => parsePositiveIntId('0', 'medicine ID'), /Invalid medicine ID/);
  assert.throws(() => parsePositiveIntId('-5', 'medicine ID'), /Invalid medicine ID/);
  assert.throws(() => parsePositiveIntId('abc', 'medicine ID'), /Invalid medicine ID/);

  const middleware = validateBody(loginSchema, 'Invalid login');
  const invalidReq = { body: { email: 'bad-email', password: '' } } as Request;
  let capturedError: unknown = null;
  middleware(invalidReq, {} as Response, (err?: unknown) => {
    capturedError = err;
  });
  assert.ok(capturedError instanceof AppError);
  assert.equal((capturedError as AppError).status, 400);

  const validReq = { body: { email: 'user@pharmafind.lb', password: 'secret' } } as Request;
  let validErr: unknown = 'unset';
  middleware(validReq, {} as Response, (err?: unknown) => {
    validErr = err;
  });
  assert.equal(validErr, undefined);

  const paramMiddleware = validatePositiveIntParam('id', 'pharmacy ID');
  let paramErr: unknown = null;
  paramMiddleware({ params: { id: 'not-a-number' } } as unknown as Request, {} as Response, (err?: unknown) => {
    paramErr = err;
  });
  assert.ok(paramErr instanceof AppError);
  assert.equal((paramErr as AppError).status, 400);
});

test('controller Zod schemas enforce field constraints across models', () => {
  assert.equal(
    registerCustomerSchema.safeParse({
      email: 'dana@example.com',
      password: 'Password123',
      fullName: 'Dana Khoury',
    }).success,
    true,
  );
  assert.equal(
    registerCustomerSchema.safeParse({
      email: 'dana@example.com',
      password: 'short',
      fullName: 'Dana',
    }).success,
    false,
  );

  assert.equal(
    createPharmacySchema.safeParse({
      name: 'Cedars Pharmacy',
      licenseNumber: 'PH-9901',
      phone: '+961 1 555 222',
      governorate: 'Beirut',
      city: 'Hamra',
      address: 'Bliss Street 12',
      latitude: 33.89,
      longitude: 35.48,
    }).success,
    true,
  );
  assert.equal(
    createPharmacySchema.safeParse({
      name: 'Bad Lat',
      licenseNumber: 'PH-9901',
      phone: '+961 1 555 222',
      governorate: 'Beirut',
      city: 'Hamra',
      address: 'Bliss Street 12',
      latitude: 120,
      longitude: 35.48,
    }).success,
    false,
  );

  assert.equal(
    hoursArraySchema.safeParse({
      hours: [{ dayOfWeek: 1, openTime: '08:00', closeTime: '20:00', isClosed: false }],
    }).success,
    true,
  );
  assert.equal(
    hoursArraySchema.safeParse({
      hours: [{ dayOfWeek: 9, openTime: '8am', closeTime: '20:00', isClosed: false }],
    }).success,
    false,
  );

  assert.equal(
    medicineSchema.safeParse({
      categoryId: 1,
      brandName: 'Augmentin',
      genericName: 'Amoxicillin',
      strength: '1000 mg',
      dosageForm: 'Tablet',
      manufacturer: 'GSK',
      documentRequirement: 'PRESCRIPTION',
    }).success,
    true,
  );

  assert.equal(
    addInventorySchema.safeParse({
      pharmacyId: 1,
      medicineId: 2,
      quantity: 10,
      unitPrice: 12.5,
    }).success,
    true,
  );
  assert.equal(
    addInventorySchema.safeParse({
      pharmacyId: 1,
      medicineId: 2,
      quantity: -1,
      unitPrice: 12.5,
    }).success,
    false,
  );

  assert.equal(reviewPrescriptionSchema.safeParse({ status: 'APPROVED' }).success, true);
  assert.equal(reviewPrescriptionSchema.safeParse({ status: 'PENDING' }).success, false);
  assert.equal(
    adminBootstrapSchema.safeParse({
      email: 'admin@pharmafind.lb',
      fullName: 'Platform Admin',
      password: 'StrongPassword123',
    }).success,
    true,
  );
});
