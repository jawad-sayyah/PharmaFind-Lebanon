
export interface UserRow {
  id: number;
  email: string;
  passwordHash: string | null;
  fullName: string;
  phone: string | null;
  address: string | null;
  city: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PharmacyManagerRow {
  id: number;
  email: string;
  passwordHash: string | null;
  fullName: string;
  phone: string;
  licenseNumber: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminRow {
  id: number;
  email: string;
  passwordHash: string | null;
  fullName: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PharmacyRow {
  id: number;
  managerId: number;
  name: string;
  licenseNumber: string;
  phone: string;
  email: string | null;
  governorate: string;
  city: string;
  address: string;
  latitude: number;
  longitude: number;
  approvalStatus: string;
  isActive: boolean;
  rejectionReason: string | null;
  reviewedBy: number | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PharmacyHourRow {
  id: number;
  pharmacyId: number;
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export interface MedicineCategoryRow {
  id: number;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MedicineRow {
  id: number;
  categoryId: number;
  brandName: string;
  genericName: string;
  strength: string;
  dosageForm: string;
  manufacturer: string;
  description: string | null;
  documentRequirement: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PharmacyInventoryRow {
  id: number;
  pharmacyId: number;
  medicineId: number;
  quantity: number;
  reservedQuantity: number;
  unitPrice: string;
  isAvailable: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReservationRow {
  id: number;
  reservationCode: string;
  userId: number;
  pharmacyId: number;
  status: string;
  customerNotes: string | null;
  rejectionReason: string | null;
  expiresAt: Date;
  confirmedAt: Date | null;
  readyAt: Date | null;
  pickedUpAt: Date | null;
  cancelledAt: Date | null;
  expiredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReservationItemRow {
  id: number;
  reservationId: number;
  inventoryId: number;
  medicineId: number;
  quantity: number;
  unitPrice: string;
  requiresDocument: boolean;
  documentRequirement: string;
  createdAt: Date;
}

export interface PrescriptionDocumentRow {
  id: number;
  reservationItemId: number;
  userId: number;
  storedFilename: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  verificationStatus: string;
  reviewNotes: string | null;
  reviewedBy: number | null;
  reviewedAt: Date | null;
  isCurrent: boolean;
  createdAt: Date;
}

export interface InventoryLogRow {
  id: number;
  inventoryId: number;
  pharmacyId: number;
  medicineId: number;
  reservationId: number | null;
  actionType: string;
  quantityChange: number;
  reservedChange: number;
  quantityBefore: number;
  quantityAfter: number;
  reservedBefore: number;
  reservedAfter: number;
  actorRole: string;
  actorId: number | null;
  notes: string | null;
  createdAt: Date;
}

export interface NotificationRow {
  id: number;
  recipientRole: string;
  recipientId: number;
  type: string;
  title: string;
  message: string;
  referenceType: string | null;
  referenceId: number | null;
  isRead: boolean;
  createdAt: Date;
}

// Raw PostgreSQL record type for mapper helpers
type PgRecord = Record<string, any>;

export function mapUser(r: PgRecord): UserRow {
  return {
    id: r.id,
    email: r.email,
    passwordHash: r.password_hash ?? null,
    fullName: r.full_name,
    phone: r.phone ?? null,
    address: r.address ?? null,
    city: r.city ?? null,
    isActive: r.is_active,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function mapPharmacyManager(r: PgRecord): PharmacyManagerRow {
  return {
    id: r.id,
    email: r.email,
    passwordHash: r.password_hash ?? null,
    fullName: r.full_name,
    phone: r.phone,
    licenseNumber: r.license_number,
    isActive: r.is_active,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function mapAdmin(r: PgRecord): AdminRow {
  return {
    id: r.id,
    email: r.email,
    passwordHash: r.password_hash ?? null,
    fullName: r.full_name,
    isActive: r.is_active,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function mapPharmacy(r: PgRecord): PharmacyRow {
  return {
    id: r.id,
    managerId: r.manager_id,
    name: r.name,
    licenseNumber: r.license_number,
    phone: r.phone,
    email: r.email ?? null,
    governorate: r.governorate,
    city: r.city,
    address: r.address,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    approvalStatus: r.approval_status,
    isActive: r.is_active,
    rejectionReason: r.rejection_reason ?? null,
    reviewedBy: r.reviewed_by ?? null,
    reviewedAt: r.reviewed_at ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function mapPharmacyHour(r: PgRecord): PharmacyHourRow {
  return {
    id: r.id,
    pharmacyId: r.pharmacy_id,
    dayOfWeek: r.day_of_week,
    openTime: r.open_time,
    closeTime: r.close_time,
    isClosed: r.is_closed,
  };
}

export function mapMedicineCategory(r: PgRecord): MedicineCategoryRow {
  return {
    id: r.id,
    name: r.name,
    description: r.description ?? null,
    isActive: r.is_active,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function mapMedicine(r: PgRecord): MedicineRow {
  return {
    id: r.id,
    categoryId: r.category_id,
    brandName: r.brand_name,
    genericName: r.generic_name,
    strength: r.strength,
    dosageForm: r.dosage_form,
    manufacturer: r.manufacturer,
    description: r.description ?? null,
    documentRequirement: r.document_requirement,
    isActive: r.is_active,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function mapPharmacyInventory(r: PgRecord): PharmacyInventoryRow {
  return {
    id: r.id,
    pharmacyId: r.pharmacy_id,
    medicineId: r.medicine_id,
    quantity: r.quantity,
    reservedQuantity: r.reserved_quantity,
    unitPrice: String(r.unit_price),
    isAvailable: r.is_available,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function mapReservation(r: PgRecord): ReservationRow {
  return {
    id: r.id,
    reservationCode: r.reservation_code,
    userId: r.user_id,
    pharmacyId: r.pharmacy_id,
    status: r.status,
    customerNotes: r.customer_notes ?? null,
    rejectionReason: r.rejection_reason ?? null,
    expiresAt: r.expires_at,
    confirmedAt: r.confirmed_at ?? null,
    readyAt: r.ready_at ?? null,
    pickedUpAt: r.picked_up_at ?? null,
    cancelledAt: r.cancelled_at ?? null,
    expiredAt: r.expired_at ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function mapReservationItem(r: PgRecord): ReservationItemRow {
  return {
    id: r.id,
    reservationId: r.reservation_id,
    inventoryId: r.inventory_id,
    medicineId: r.medicine_id,
    quantity: r.quantity,
    unitPrice: String(r.unit_price),
    requiresDocument: r.requires_document,
    documentRequirement: r.document_requirement,
    createdAt: r.created_at,
  };
}

export function mapPrescriptionDocument(r: PgRecord): PrescriptionDocumentRow {
  return {
    id: r.id,
    reservationItemId: r.reservation_item_id,
    userId: r.user_id,
    storedFilename: r.stored_filename,
    originalFilename: r.original_filename,
    mimeType: r.mime_type,
    fileSize: r.file_size,
    verificationStatus: r.verification_status,
    reviewNotes: r.review_notes ?? null,
    reviewedBy: r.reviewed_by ?? null,
    reviewedAt: r.reviewed_at ?? null,
    isCurrent: r.is_current,
    createdAt: r.created_at,
  };
}

export function mapInventoryLog(r: PgRecord): InventoryLogRow {
  return {
    id: r.id,
    inventoryId: r.inventory_id,
    pharmacyId: r.pharmacy_id,
    medicineId: r.medicine_id,
    reservationId: r.reservation_id ?? null,
    actionType: r.action_type,
    quantityChange: r.quantity_change,
    reservedChange: r.reserved_change,
    quantityBefore: r.quantity_before,
    quantityAfter: r.quantity_after,
    reservedBefore: r.reserved_before,
    reservedAfter: r.reserved_after,
    actorRole: r.actor_role,
    actorId: r.actor_id ?? null,
    notes: r.notes ?? null,
    createdAt: r.created_at,
  };
}

export function mapNotification(r: PgRecord): NotificationRow {
  return {
    id: r.id,
    recipientRole: r.recipient_role,
    recipientId: r.recipient_id,
    type: r.type,
    title: r.title,
    message: r.message,
    referenceType: r.reference_type ?? null,
    referenceId: r.reference_id ?? null,
    isRead: r.is_read,
    createdAt: r.created_at,
  };
}
