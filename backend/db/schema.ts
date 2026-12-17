import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Customers
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  firebaseUid: text('firebase_uid').unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  phone: text('phone'),
  address: text('address'),
  city: text('city'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. Pharmacy Managers
export const pharmacyManagers = pgTable('pharmacy_managers', {
  id: serial('id').primaryKey(),
  firebaseUid: text('firebase_uid').unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  licenseNumber: text('license_number').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 3. Administrators
export const admins = pgTable('admins', {
  id: serial('id').primaryKey(),
  firebaseUid: text('firebase_uid').unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 4. Pharmacies
export const pharmacies = pgTable(
  'pharmacies',
  {
    id: serial('id').primaryKey(),
    managerId: integer('manager_id')
      .references(() => pharmacyManagers.id)
      .notNull(),
    name: text('name').notNull(),
    licenseNumber: text('license_number').notNull().unique(),
    phone: text('phone').notNull(),
    email: text('email'),
    governorate: text('governorate').notNull(),
    city: text('city').notNull(),
    address: text('address').notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    approvalStatus: text('approval_status').default('PENDING').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    rejectionReason: text('rejection_reason'),
    reviewedBy: integer('reviewed_by').references(() => admins.id),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_pharmacies_manager').on(table.managerId),
    index('idx_pharmacies_status').on(table.approvalStatus),
    index('idx_pharmacies_city').on(table.city),
    check(
      'chk_pharmacies_approval_status',
      sql`${table.approvalStatus} IN ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED')`,
    ),
    check('chk_pharmacies_lat', sql`${table.latitude} >= -90 AND ${table.latitude} <= 90`),
    check('chk_pharmacies_lng', sql`${table.longitude} >= -180 AND ${table.longitude} <= 180`),
  ],
);

// 5. Pharmacy Working Hours
export const pharmacyHours = pgTable(
  'pharmacy_hours',
  {
    id: serial('id').primaryKey(),
    pharmacyId: integer('pharmacy_id')
      .references(() => pharmacies.id, { onDelete: 'cascade' })
      .notNull(),
    dayOfWeek: integer('day_of_week').notNull(), // 0 = Sunday .. 6 = Saturday
    openTime: text('open_time').default('08:30').notNull(),
    closeTime: text('close_time').default('21:00').notNull(),
    isClosed: boolean('is_closed').default(false).notNull(),
  },
  (table) => [
    uniqueIndex('uq_pharmacy_hours_day').on(table.pharmacyId, table.dayOfWeek),
    check('chk_pharmacy_hours_day', sql`${table.dayOfWeek} >= 0 AND ${table.dayOfWeek} <= 6`),
  ],
);

// 6. Medicine Categories
export const medicineCategories = pgTable('medicine_categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 7. Central Medicine Catalog
export const medicines = pgTable(
  'medicines',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .references(() => medicineCategories.id)
      .notNull(),
    brandName: text('brand_name').notNull(),
    genericName: text('generic_name').notNull(),
    strength: text('strength').notNull(),
    dosageForm: text('dosage_form').notNull(),
    manufacturer: text('manufacturer').notNull(),
    description: text('description'),
    documentRequirement: text('document_requirement').default('NONE').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_medicines_brand').on(table.brandName),
    index('idx_medicines_generic').on(table.genericName),
    index('idx_medicines_category').on(table.categoryId),
    check(
      'chk_medicines_doc_req',
      sql`${table.documentRequirement} IN ('NONE', 'PRESCRIPTION', 'CONTROLLED_AUTH')`,
    ),
  ],
);

// 8. Pharmacy Inventory
export const pharmacyInventory = pgTable(
  'pharmacy_inventory',
  {
    id: serial('id').primaryKey(),
    pharmacyId: integer('pharmacy_id')
      .references(() => pharmacies.id, { onDelete: 'cascade' })
      .notNull(),
    medicineId: integer('medicine_id')
      .references(() => medicines.id)
      .notNull(),
    quantity: integer('quantity').default(0).notNull(),
    reservedQuantity: integer('reserved_quantity').default(0).notNull(),
    unitPrice: numeric('unit_price', { precision: 10, scale: 2 }).notNull(),
    isAvailable: boolean('is_available').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_inventory_pharmacy_medicine').on(table.pharmacyId, table.medicineId),
    index('idx_inventory_medicine').on(table.medicineId),
    index('idx_inventory_pharmacy').on(table.pharmacyId),
    check('chk_inventory_qty_nonneg', sql`${table.quantity} >= 0`),
    check('chk_inventory_reserved_nonneg', sql`${table.reservedQuantity} >= 0`),
    check('chk_inventory_reserved_lte_qty', sql`${table.reservedQuantity} <= ${table.quantity}`),
    check('chk_inventory_price_nonneg', sql`${table.unitPrice} >= 0`),
  ],
);

// 9. Reservations
export const reservations = pgTable(
  'reservations',
  {
    id: serial('id').primaryKey(),
    reservationCode: text('reservation_code').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    pharmacyId: integer('pharmacy_id')
      .references(() => pharmacies.id)
      .notNull(),
    status: text('status').default('PENDING').notNull(),
    customerNotes: text('customer_notes'),
    rejectionReason: text('rejection_reason'),
    expiresAt: timestamp('expires_at').notNull(),
    confirmedAt: timestamp('confirmed_at'),
    readyAt: timestamp('ready_at'),
    pickedUpAt: timestamp('picked_up_at'),
    cancelledAt: timestamp('cancelled_at'),
    expiredAt: timestamp('expired_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_reservations_user').on(table.userId),
    index('idx_reservations_pharmacy').on(table.pharmacyId),
    index('idx_reservations_status_expires').on(table.status, table.expiresAt),
    check(
      'chk_reservations_status',
      sql`${table.status} IN ('PENDING', 'CONFIRMED', 'READY_FOR_PICKUP', 'PICKED_UP', 'REJECTED', 'CANCELLED', 'EXPIRED')`,
    ),
  ],
);

// 10. Reservation Items
export const reservationItems = pgTable(
  'reservation_items',
  {
    id: serial('id').primaryKey(),
    reservationId: integer('reservation_id')
      .references(() => reservations.id, { onDelete: 'cascade' })
      .notNull(),
    inventoryId: integer('inventory_id')
      .references(() => pharmacyInventory.id)
      .notNull(),
    medicineId: integer('medicine_id')
      .references(() => medicines.id)
      .notNull(),
    quantity: integer('quantity').notNull(),
    unitPrice: numeric('unit_price', { precision: 10, scale: 2 }).notNull(),
    requiresDocument: boolean('requires_document').default(false).notNull(),
    documentRequirement: text('document_requirement').default('NONE').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_reservation_items_res').on(table.reservationId),
    check('chk_reservation_item_qty_pos', sql`${table.quantity} > 0`),
    check('chk_reservation_item_price_nonneg', sql`${table.unitPrice} >= 0`),
  ],
);

// 11. Prescription Documents
export const prescriptionDocuments = pgTable(
  'prescription_documents',
  {
    id: serial('id').primaryKey(),
    reservationItemId: integer('reservation_item_id')
      .references(() => reservationItems.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    storedFilename: text('stored_filename').notNull(),
    originalFilename: text('original_filename').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSize: integer('file_size').notNull(),
    verificationStatus: text('verification_status').default('PENDING').notNull(),
    reviewNotes: text('review_notes'),
    reviewedBy: integer('reviewed_by').references(() => pharmacyManagers.id),
    reviewedAt: timestamp('reviewed_at'),
    isCurrent: boolean('is_current').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_prescription_docs_item').on(table.reservationItemId),
    check(
      'chk_prescription_status',
      sql`${table.verificationStatus} IN ('PENDING', 'APPROVED', 'REJECTED')`,
    ),
    check('chk_prescription_filesize_pos', sql`${table.fileSize} > 0`),
  ],
);

// 12. Inventory Logs
export const inventoryLogs = pgTable(
  'inventory_logs',
  {
    id: serial('id').primaryKey(),
    inventoryId: integer('inventory_id')
      .references(() => pharmacyInventory.id, { onDelete: 'cascade' })
      .notNull(),
    pharmacyId: integer('pharmacy_id')
      .references(() => pharmacies.id)
      .notNull(),
    medicineId: integer('medicine_id')
      .references(() => medicines.id)
      .notNull(),
    reservationId: integer('reservation_id').references(() => reservations.id),
    actionType: text('action_type').notNull(),
    quantityChange: integer('quantity_change').default(0).notNull(),
    reservedChange: integer('reserved_change').default(0).notNull(),
    quantityBefore: integer('quantity_before').notNull(),
    quantityAfter: integer('quantity_after').notNull(),
    reservedBefore: integer('reserved_before').notNull(),
    reservedAfter: integer('reserved_after').notNull(),
    actorRole: text('actor_role').notNull(),
    actorId: integer('actor_id'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_inventory_logs_pharmacy').on(table.pharmacyId, table.createdAt),
    index('idx_inventory_logs_inventory').on(table.inventoryId),
  ],
);

// 13. Notifications (BRD Enhancement)
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    recipientRole: text('recipient_role').notNull(),
    recipientId: integer('recipient_id').notNull(),
    type: text('type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    referenceType: text('reference_type'),
    referenceId: integer('reference_id'),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_notifications_recipient').on(table.recipientRole, table.recipientId, table.isRead),
    check(
      'chk_notifications_role',
      sql`${table.recipientRole} IN ('CUSTOMER', 'PHARMACY_MANAGER', 'ADMIN')`,
    ),
  ],
);

// Drizzle Relations
export const pharmacyManagersRelations = relations(pharmacyManagers, ({ many }) => ({
  pharmacies: many(pharmacies),
}));

export const pharmaciesRelations = relations(pharmacies, ({ one, many }) => ({
  manager: one(pharmacyManagers, {
    fields: [pharmacies.managerId],
    references: [pharmacyManagers.id],
  }),
  hours: many(pharmacyHours),
  inventory: many(pharmacyInventory),
  reservations: many(reservations),
}));

export const pharmacyHoursRelations = relations(pharmacyHours, ({ one }) => ({
  pharmacy: one(pharmacies, {
    fields: [pharmacyHours.pharmacyId],
    references: [pharmacies.id],
  }),
}));

export const medicineCategoriesRelations = relations(medicineCategories, ({ many }) => ({
  medicines: many(medicines),
}));

export const medicinesRelations = relations(medicines, ({ one, many }) => ({
  category: one(medicineCategories, {
    fields: [medicines.categoryId],
    references: [medicineCategories.id],
  }),
  inventory: many(pharmacyInventory),
}));

export const pharmacyInventoryRelations = relations(pharmacyInventory, ({ one }) => ({
  pharmacy: one(pharmacies, {
    fields: [pharmacyInventory.pharmacyId],
    references: [pharmacies.id],
  }),
  medicine: one(medicines, {
    fields: [pharmacyInventory.medicineId],
    references: [medicines.id],
  }),
}));

export const reservationsRelations = relations(reservations, ({ one, many }) => ({
  customer: one(users, {
    fields: [reservations.userId],
    references: [users.id],
  }),
  pharmacy: one(pharmacies, {
    fields: [reservations.pharmacyId],
    references: [pharmacies.id],
  }),
  items: many(reservationItems),
}));

export const reservationItemsRelations = relations(reservationItems, ({ one, many }) => ({
  reservation: one(reservations, {
    fields: [reservationItems.reservationId],
    references: [reservations.id],
  }),
  inventory: one(pharmacyInventory, {
    fields: [reservationItems.inventoryId],
    references: [pharmacyInventory.id],
  }),
  medicine: one(medicines, {
    fields: [reservationItems.medicineId],
    references: [medicines.id],
  }),
  documents: many(prescriptionDocuments),
}));

export const prescriptionDocumentsRelations = relations(prescriptionDocuments, ({ one }) => ({
  reservationItem: one(reservationItems, {
    fields: [prescriptionDocuments.reservationItemId],
    references: [reservationItems.id],
  }),
  customer: one(users, {
    fields: [prescriptionDocuments.userId],
    references: [users.id],
  }),
}));
