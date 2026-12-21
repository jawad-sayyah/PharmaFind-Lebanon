import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateAvailableQuantity,
  canConfirmReservationWithDocuments,
  canReserveQuantity,
  canTransitionReservation,
  computeHaversineKm,
  isTerminalReservationStatus,
  validateUploadMetadata,
} from '../domain/rules.ts';

test('calculateAvailableQuantity enforces physical and reserved stock invariants', () => {
  assert.equal(calculateAvailableQuantity(25, 10), 15);
  assert.equal(calculateAvailableQuantity(10, 10), 0);
  assert.equal(calculateAvailableQuantity(0, 0), 0);
  assert.throws(() => calculateAvailableQuantity(5, 6), /exceed/);
  assert.throws(() => calculateAvailableQuantity(-1, 0), /negative/);
  assert.throws(() => calculateAvailableQuantity(10, -2), /negative/);
  assert.throws(() => calculateAvailableQuantity(1.5, 0), /integers/);
});

test('canReserveQuantity blocks disabled listings, non-positive counts, and over-reservation', () => {
  assert.deepEqual(canReserveQuantity(10, 4, 6, true), { ok: true, availableQuantity: 6 });

  const overRequested = canReserveQuantity(10, 4, 7, true);
  assert.equal(overRequested.ok, false);
  assert.equal(overRequested.availableQuantity, 6);
  assert.match(overRequested.reason ?? '', /Insufficient available stock/);

  const disabled = canReserveQuantity(10, 4, 1, false);
  assert.equal(disabled.ok, false);
  assert.match(disabled.reason ?? '', /disabled/i);

  assert.equal(canReserveQuantity(10, 4, 0, true).ok, false);
  assert.equal(canReserveQuantity(10, 4, -3, true).ok, false);
  assert.equal(canReserveQuantity(10, 4, 1.2, true).ok, false);
});

test('canTransitionReservation enforces role permissions and valid state transitions', () => {
  // Manager transitions
  assert.equal(canTransitionReservation('PENDING', 'CONFIRMED', 'PHARMACY_MANAGER').ok, true);
  assert.equal(canTransitionReservation('PENDING', 'REJECTED', 'PHARMACY_MANAGER').ok, true);
  assert.equal(canTransitionReservation('CONFIRMED', 'READY_FOR_PICKUP', 'PHARMACY_MANAGER').ok, true);
  assert.equal(canTransitionReservation('READY_FOR_PICKUP', 'PICKED_UP', 'PHARMACY_MANAGER').ok, true);

  // Blocked role escalations
  assert.equal(canTransitionReservation('PENDING', 'CONFIRMED', 'CUSTOMER').ok, false);
  assert.equal(canTransitionReservation('PENDING', 'REJECTED', 'ADMIN').ok, false);
  assert.equal(canTransitionReservation('CONFIRMED', 'READY_FOR_PICKUP', 'CUSTOMER').ok, false);
  assert.equal(canTransitionReservation('READY_FOR_PICKUP', 'PICKED_UP', 'SYSTEM').ok, false);

  // Skipping steps is blocked
  assert.equal(canTransitionReservation('PENDING', 'READY_FOR_PICKUP', 'PHARMACY_MANAGER').ok, false);
  assert.equal(canTransitionReservation('PENDING', 'PICKED_UP', 'PHARMACY_MANAGER').ok, false);

  // Cancel & expire permissions
  assert.equal(canTransitionReservation('PENDING', 'CANCELLED', 'CUSTOMER').ok, true);
  assert.equal(canTransitionReservation('READY_FOR_PICKUP', 'CANCELLED', 'ADMIN').ok, true);
  assert.equal(canTransitionReservation('PENDING', 'CANCELLED', 'PHARMACY_MANAGER').ok, false);
  assert.equal(canTransitionReservation('PENDING', 'EXPIRED', 'SYSTEM').ok, true);
  assert.equal(canTransitionReservation('CONFIRMED', 'EXPIRED', 'ADMIN').ok, true);
  assert.equal(canTransitionReservation('CONFIRMED', 'EXPIRED', 'CUSTOMER').ok, false);

  // Terminal states cannot transition anywhere
  for (const terminal of ['PICKED_UP', 'REJECTED', 'CANCELLED', 'EXPIRED'] as const) {
    assert.equal(isTerminalReservationStatus(terminal), true);
    assert.equal(canTransitionReservation(terminal, 'CANCELLED', 'ADMIN').ok, false);
    assert.equal(canTransitionReservation(terminal, 'CONFIRMED', 'PHARMACY_MANAGER').ok, false);
  }
  assert.equal(isTerminalReservationStatus('PENDING'), false);
  assert.equal(isTerminalReservationStatus('CONFIRMED'), false);
  assert.equal(isTerminalReservationStatus('READY_FOR_PICKUP'), false);
});

test('canConfirmReservationWithDocuments blocks unapproved prescription or controlled-auth items', () => {
  const okResult = canConfirmReservationWithDocuments([
    { id: 1, requiresDocument: false, currentDocumentStatus: null },
    { id: 2, requiresDocument: true, currentDocumentStatus: 'APPROVED' },
  ]);
  assert.equal(okResult.ok, true);
  assert.equal(okResult.blockingItems.length, 0);

  const pendingResult = canConfirmReservationWithDocuments([
    { id: 10, medicineName: 'Augmentin', requiresDocument: true, currentDocumentStatus: 'PENDING' },
    { id: 11, medicineName: 'Panadol', requiresDocument: false, currentDocumentStatus: null },
  ]);
  assert.equal(pendingResult.ok, false);
  assert.deepEqual(
    pendingResult.blockingItems.map((i) => i.id),
    [10],
  );

  const missingResult = canConfirmReservationWithDocuments([
    { id: 12, medicineName: 'Rivotril', requiresDocument: true, currentDocumentStatus: null },
  ]);
  assert.equal(missingResult.ok, false);
  assert.equal(missingResult.blockingItems[0]?.id, 12);
});

test('computeHaversineKm returns accurate Lebanese inter-city distances and zero for identical points', () => {
  assert.equal(computeHaversineKm(33.8995, 35.4812, 33.8995, 35.4812), 0);
  const hamraToJounieh = computeHaversineKm(33.8995, 35.4812, 33.9808, 35.6178);
  assert.ok(hamraToJounieh > 14 && hamraToJounieh < 18);
  const hamraToTripoli = computeHaversineKm(33.8995, 35.4812, 34.4494, 35.8152);
  assert.ok(hamraToTripoli > 65 && hamraToTripoli < 75);
});

test('validateUploadMetadata permits PDF/images and rejects unsafe types, extensions, empty or oversized files', () => {
  const maxBytes = 5 * 1024 * 1024;
  assert.deepEqual(validateUploadMetadata('application/pdf', 'rx.pdf', 2048, maxBytes), {
    ok: true,
    ext: '.pdf',
  });
  assert.deepEqual(validateUploadMetadata('IMAGE/JPEG', 'Scan.JPG', 4096, maxBytes), {
    ok: true,
    ext: '.jpg',
  });
  assert.equal(validateUploadMetadata('image/webp', 'photo.webp', 1024, maxBytes).ok, true);
  assert.equal(validateUploadMetadata('text/html', 'xss.html', 512, maxBytes).ok, false);
  assert.equal(validateUploadMetadata('application/pdf', 'payload.js', 512, maxBytes).ok, false);
  assert.equal(validateUploadMetadata('image/png', 'empty.png', 0, maxBytes).ok, false);
  assert.equal(validateUploadMetadata('image/png', 'huge.png', maxBytes + 1, maxBytes).ok, false);
});
