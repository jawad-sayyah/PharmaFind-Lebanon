import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import {
  generateReservationCode,
  generateSafeStoredFilename,
  getJwtExpiresIn,
  getJwtExpiresInMs,
  hashPassword,
  parseDurationToMs,
  signSessionJwt,
  verifyPassword,
  verifySessionJwt,
} from '../utils/crypto.ts';
import {
  getMaxUploadBytes,
  PRIVATE_UPLOAD_DIR,
  resolvePrivateUploadPath,
} from '../utils/storage.ts';

test('hashPassword and verifyPassword use salted scrypt hashes and reject mismatches', () => {
  const hash1 = hashPassword('PharmaFind#2026');
  const hash2 = hashPassword('PharmaFind#2026');

  assert.notEqual(hash1, hash2);
  assert.equal(hash1.split(':').length, 2);
  assert.equal(verifyPassword('PharmaFind#2026', hash1), true);
  assert.equal(verifyPassword('WrongPassword', hash1), false);
  assert.equal(verifyPassword('PharmaFind#2026', null), false);
  assert.equal(verifyPassword('PharmaFind#2026', 'malformed-hash'), false);
});

test('signSessionJwt and verifySessionJwt round-trip actor claims and reject tampered tokens', () => {
  const token = signSessionJwt({
    sub: 42,
    role: 'PHARMACY_MANAGER',
    email: 'manager@pharmafind.lb',
  });

  const decoded = verifySessionJwt(token);
  assert.deepEqual(decoded, {
    sub: 42,
    role: 'PHARMACY_MANAGER',
    email: 'manager@pharmafind.lb',
  });

  // Tamper with payload segment
  const parts = token.split('.');
  assert.equal(parts.length, 3);
  const tampered = `${parts[0]}.${parts[1]}x.${parts[2]}`;
  assert.equal(verifySessionJwt(tampered), null);
  assert.equal(verifySessionJwt('not-a-jwt'), null);
});

test('JWT_EXPIRES_IN parses valid durations, falls back to 12h, and sets token exp claim', () => {
  assert.equal(parseDurationToMs('30m'), 30 * 60 * 1000);
  assert.equal(parseDurationToMs('12h'), 12 * 60 * 60 * 1000);
  assert.equal(parseDurationToMs('7d'), 7 * 24 * 60 * 60 * 1000);
  assert.equal(parseDurationToMs('3600'), 3600 * 1000);
  assert.equal(parseDurationToMs('invalid'), null);
  assert.equal(parseDurationToMs('0h'), null);

  const prev = process.env['JWT_EXPIRES_IN'];
  try {
    delete process.env['JWT_EXPIRES_IN'];
    assert.equal(getJwtExpiresIn(), '12h');
    assert.equal(getJwtExpiresInMs(), 12 * 60 * 60 * 1000);

    process.env['JWT_EXPIRES_IN'] = '2h';
    assert.equal(getJwtExpiresIn(), '2h');
    assert.equal(getJwtExpiresInMs(), 2 * 60 * 60 * 1000);

    const token = signSessionJwt({ sub: 7, role: 'CUSTOMER', email: 'c@pharmafind.lb' });
    const decoded = jwt.decode(token) as { iat?: number; exp?: number };
    assert.equal((decoded.exp ?? 0) - (decoded.iat ?? 0), 2 * 60 * 60);

    process.env['JWT_EXPIRES_IN'] = 'bad-value';
    assert.equal(getJwtExpiresIn(), '12h');
    assert.equal(getJwtExpiresInMs(), 12 * 60 * 60 * 1000);
  } finally {
    if (prev === undefined) delete process.env['JWT_EXPIRES_IN'];
    else process.env['JWT_EXPIRES_IN'] = prev;
  }
});

test('generateReservationCode and generateSafeStoredFilename produce expected formats', () => {
  const code = generateReservationCode();
  assert.match(code, /^PF-[A-Z0-9]{4}-[A-F0-9]{6}$/);

  const filename = generateSafeStoredFilename('.pdf');
  assert.match(filename, /^rx_[0-9a-f-]{36}\.pdf$/);
});

test('resolvePrivateUploadPath prevents directory traversal and resolves inside PRIVATE_UPLOAD_DIR', () => {
  const safe = resolvePrivateUploadPath('rx_sample.pdf');
  assert.equal(safe, path.join(PRIVATE_UPLOAD_DIR, 'rx_sample.pdf'));

  // Path traversal attempts get sanitized to basename inside PRIVATE_UPLOAD_DIR
  const sanitized = resolvePrivateUploadPath('../../etc/passwd');
  assert.equal(sanitized, path.join(PRIVATE_UPLOAD_DIR, 'passwd'));
  assert.ok(sanitized.startsWith(PRIVATE_UPLOAD_DIR + path.sep));
});

test('getMaxUploadBytes falls back to 5 MB when env var is missing or invalid', () => {
  const prev = process.env['UPLOAD_MAX_SIZE_MB'];
  try {
    delete process.env['UPLOAD_MAX_SIZE_MB'];
    assert.equal(getMaxUploadBytes(), 5 * 1024 * 1024);

    process.env['UPLOAD_MAX_SIZE_MB'] = '10';
    assert.equal(getMaxUploadBytes(), 10 * 1024 * 1024);

    process.env['UPLOAD_MAX_SIZE_MB'] = '-3';
    assert.equal(getMaxUploadBytes(), 5 * 1024 * 1024);
  } finally {
    if (prev === undefined) {
      delete process.env['UPLOAD_MAX_SIZE_MB'];
    } else {
      process.env['UPLOAD_MAX_SIZE_MB'] = prev;
    }
  }
});
