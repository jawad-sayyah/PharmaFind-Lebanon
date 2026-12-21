export type UserRole = 'CUSTOMER' | 'PHARMACY_MANAGER' | 'ADMIN';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export type DocumentRequirement = 'NONE' | 'PRESCRIPTION' | 'CONTROLLED_AUTH';

export type VerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type ReservationStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'READY_FOR_PICKUP'
  | 'PICKED_UP'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED';

export function calculateAvailableQuantity(quantity: number, reservedQuantity: number): number {
  if (!Number.isInteger(quantity) || !Number.isInteger(reservedQuantity)) {
    throw new Error('Quantities must be integers');
  }
  if (quantity < 0 || reservedQuantity < 0) {
    throw new Error('Quantities cannot be negative');
  }
  if (reservedQuantity > quantity) {
    throw new Error('Reserved quantity cannot exceed physical stock quantity');
  }
  return quantity - reservedQuantity;
}

export function canReserveQuantity(
  quantity: number,
  reservedQuantity: number,
  requestedQuantity: number,
  isAvailable: boolean,
): { ok: boolean; reason?: string; availableQuantity: number } {
  const availableQuantity = calculateAvailableQuantity(quantity, reservedQuantity);
  if (!isAvailable) {
    return { ok: false, reason: 'Medicine listing is currently disabled', availableQuantity };
  }
  if (!Number.isInteger(requestedQuantity) || requestedQuantity <= 0) {
    return { ok: false, reason: 'Requested quantity must be a positive integer', availableQuantity };
  }
  if (requestedQuantity > availableQuantity) {
    return {
      ok: false,
      reason: `Insufficient available stock (${availableQuantity} available, ${requestedQuantity} requested)`,
      availableQuantity,
    };
  }
  return { ok: true, availableQuantity };
}

export const VALID_RESERVATION_TRANSITIONS: Record<ReservationStatus, ReservationStatus[]> = {
  PENDING: ['CONFIRMED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  CONFIRMED: ['READY_FOR_PICKUP', 'CANCELLED', 'EXPIRED'],
  READY_FOR_PICKUP: ['PICKED_UP', 'CANCELLED', 'EXPIRED'],
  PICKED_UP: [],
  REJECTED: [],
  CANCELLED: [],
  EXPIRED: [],
};

export function canTransitionReservation(
  fromStatus: ReservationStatus,
  toStatus: ReservationStatus,
  actorRole: UserRole | 'SYSTEM',
): { ok: boolean; reason?: string } {
  const allowedTargets = VALID_RESERVATION_TRANSITIONS[fromStatus] || [];
  if (!allowedTargets.includes(toStatus)) {
    return {
      ok: false,
      reason: `Invalid status transition from ${fromStatus} to ${toStatus}`,
    };
  }

  if (toStatus === 'CANCELLED') {
    if (actorRole !== 'CUSTOMER' && actorRole !== 'ADMIN') {
      return { ok: false, reason: 'Only the customer or administrator can cancel a reservation' };
    }
    return { ok: true };
  }

  if (toStatus === 'EXPIRED') {
    if (actorRole !== 'SYSTEM' && actorRole !== 'ADMIN') {
      return { ok: false, reason: 'Only system expiration or admin can expire reservations' };
    }
    return { ok: true };
  }

  if (
    toStatus === 'CONFIRMED' ||
    toStatus === 'REJECTED' ||
    toStatus === 'READY_FOR_PICKUP' ||
    toStatus === 'PICKED_UP'
  ) {
    if (actorRole !== 'PHARMACY_MANAGER') {
      return { ok: false, reason: 'Only the assigned pharmacy manager can perform this transition' };
    }
    return { ok: true };
  }

  return { ok: false, reason: 'Unsupported transition' };
}

export interface DocumentGateItem {
  id: number;
  medicineName?: string;
  requiresDocument: boolean;
  currentDocumentStatus?: VerificationStatus | null;
}

export function canConfirmReservationWithDocuments(items: DocumentGateItem[]): {
  ok: boolean;
  blockingItems: DocumentGateItem[];
  reason?: string;
} {
  const blockingItems = items.filter(
    (item) => item.requiresDocument && item.currentDocumentStatus !== 'APPROVED',
  );
  if (blockingItems.length > 0) {
    return {
      ok: false,
      blockingItems,
      reason: 'All required prescription or authorization documents must be approved before confirming',
    };
  }
  return { ok: true, blockingItems: [] };
}

export function isTerminalReservationStatus(status: ReservationStatus): boolean {
  return status === 'PICKED_UP' || status === 'REJECTED' || status === 'CANCELLED' || status === 'EXPIRED';
}

export function computeHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export const ALLOWED_PRESCRIPTION_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const ALLOWED_PRESCRIPTION_EXTS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp']);

export function validateUploadMetadata(
  mimeType: string,
  originalFilename: string,
  fileSize: number,
  maxBytes: number,
): { ok: boolean; ext?: string; reason?: string } {
  const normalizedMime = mimeType.toLowerCase().trim();
  if (!ALLOWED_PRESCRIPTION_MIMES.has(normalizedMime)) {
    return {
      ok: false,
      reason: 'Unsupported file type. Only PDF, JPG, PNG, and WEBP files are permitted.',
    };
  }
  const dotIdx = originalFilename.lastIndexOf('.');
  const ext = dotIdx >= 0 ? originalFilename.slice(dotIdx).toLowerCase() : '';
  if (!ALLOWED_PRESCRIPTION_EXTS.has(ext)) {
    return {
      ok: false,
      reason: 'Invalid file extension. Allowed extensions: .pdf, .jpg, .jpeg, .png, .webp.',
    };
  }
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return { ok: false, reason: 'Uploaded file is empty.' };
  }
  if (fileSize > maxBytes) {
    return {
      ok: false,
      reason: `File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
    };
  }
  return { ok: true, ext };
}
