-- PharmaFind Lebanon — Pure PostgreSQL Schema (13 Tables)
-- Source of truth replacing Drizzle ORM schema definitions.
-- Safe to run repeatedly on an empty or already-initialized database.

-- 1. Customers
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  full_name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  city TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 2. Pharmacy Managers
CREATE TABLE IF NOT EXISTS pharmacy_managers (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  license_number TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 3. Administrators
CREATE TABLE IF NOT EXISTS admins (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  full_name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 4. Pharmacies
CREATE TABLE IF NOT EXISTS pharmacies (
  id SERIAL PRIMARY KEY,
  manager_id INTEGER NOT NULL REFERENCES pharmacy_managers(id),
  name TEXT NOT NULL,
  license_number TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  email TEXT,
  governorate TEXT NOT NULL,
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'PENDING',
  is_active BOOLEAN NOT NULL DEFAULT true,
  rejection_reason TEXT,
  reviewed_by INTEGER REFERENCES admins(id),
  reviewed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_pharmacies_approval_status
    CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED')),
  CONSTRAINT chk_pharmacies_lat
    CHECK (latitude >= -90 AND latitude <= 90),
  CONSTRAINT chk_pharmacies_lng
    CHECK (longitude >= -180 AND longitude <= 180)
);

CREATE INDEX IF NOT EXISTS idx_pharmacies_manager ON pharmacies (manager_id);
CREATE INDEX IF NOT EXISTS idx_pharmacies_status ON pharmacies (approval_status);
CREATE INDEX IF NOT EXISTS idx_pharmacies_city ON pharmacies (city);

-- 5. Pharmacy Working Hours
CREATE TABLE IF NOT EXISTS pharmacy_hours (
  id SERIAL PRIMARY KEY,
  pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL,
  open_time TEXT NOT NULL DEFAULT '08:30',
  close_time TEXT NOT NULL DEFAULT '21:00',
  is_closed BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT chk_pharmacy_hours_day
    CHECK (day_of_week >= 0 AND day_of_week <= 6)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pharmacy_hours_day
  ON pharmacy_hours (pharmacy_id, day_of_week);

-- 6. Medicine Categories
CREATE TABLE IF NOT EXISTS medicine_categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 7. Central Medicine Catalog
CREATE TABLE IF NOT EXISTS medicines (
  id SERIAL PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES medicine_categories(id),
  brand_name TEXT NOT NULL,
  generic_name TEXT NOT NULL,
  strength TEXT NOT NULL,
  dosage_form TEXT NOT NULL,
  manufacturer TEXT NOT NULL,
  description TEXT,
  document_requirement TEXT NOT NULL DEFAULT 'NONE',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_medicines_doc_req
    CHECK (document_requirement IN ('NONE', 'PRESCRIPTION', 'CONTROLLED_AUTH'))
);

CREATE INDEX IF NOT EXISTS idx_medicines_brand ON medicines (brand_name);
CREATE INDEX IF NOT EXISTS idx_medicines_generic ON medicines (generic_name);
CREATE INDEX IF NOT EXISTS idx_medicines_category ON medicines (category_id);

-- 8. Pharmacy Inventory
CREATE TABLE IF NOT EXISTS pharmacy_inventory (
  id SERIAL PRIMARY KEY,
  pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id),
  quantity INTEGER NOT NULL DEFAULT 0,
  reserved_quantity INTEGER NOT NULL DEFAULT 0,
  unit_price NUMERIC(10, 2) NOT NULL,
  is_available BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_inventory_qty_nonneg CHECK (quantity >= 0),
  CONSTRAINT chk_inventory_reserved_nonneg CHECK (reserved_quantity >= 0),
  CONSTRAINT chk_inventory_reserved_lte_qty CHECK (reserved_quantity <= quantity),
  CONSTRAINT chk_inventory_price_nonneg CHECK (unit_price >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_pharmacy_medicine
  ON pharmacy_inventory (pharmacy_id, medicine_id);
CREATE INDEX IF NOT EXISTS idx_inventory_medicine ON pharmacy_inventory (medicine_id);
CREATE INDEX IF NOT EXISTS idx_inventory_pharmacy ON pharmacy_inventory (pharmacy_id);

-- 9. Reservations
CREATE TABLE IF NOT EXISTS reservations (
  id SERIAL PRIMARY KEY,
  reservation_code TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id),
  status TEXT NOT NULL DEFAULT 'PENDING',
  customer_notes TEXT,
  rejection_reason TEXT,
  expires_at TIMESTAMP NOT NULL,
  confirmed_at TIMESTAMP,
  ready_at TIMESTAMP,
  picked_up_at TIMESTAMP,
  cancelled_at TIMESTAMP,
  expired_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_reservations_status
    CHECK (status IN ('PENDING', 'CONFIRMED', 'READY_FOR_PICKUP', 'PICKED_UP', 'REJECTED', 'CANCELLED', 'EXPIRED'))
);

CREATE INDEX IF NOT EXISTS idx_reservations_user ON reservations (user_id);
CREATE INDEX IF NOT EXISTS idx_reservations_pharmacy ON reservations (pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_reservations_status_expires ON reservations (status, expires_at);

-- 10. Reservation Items
CREATE TABLE IF NOT EXISTS reservation_items (
  id SERIAL PRIMARY KEY,
  reservation_id INTEGER NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  inventory_id INTEGER NOT NULL REFERENCES pharmacy_inventory(id),
  medicine_id INTEGER NOT NULL REFERENCES medicines(id),
  quantity INTEGER NOT NULL,
  unit_price NUMERIC(10, 2) NOT NULL,
  requires_document BOOLEAN NOT NULL DEFAULT false,
  document_requirement TEXT NOT NULL DEFAULT 'NONE',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_reservation_item_qty_pos CHECK (quantity > 0),
  CONSTRAINT chk_reservation_item_price_nonneg CHECK (unit_price >= 0)
);

CREATE INDEX IF NOT EXISTS idx_reservation_items_res ON reservation_items (reservation_id);

-- 11. Prescription Documents
CREATE TABLE IF NOT EXISTS prescription_documents (
  id SERIAL PRIMARY KEY,
  reservation_item_id INTEGER NOT NULL REFERENCES reservation_items(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  stored_filename TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'PENDING',
  review_notes TEXT,
  reviewed_by INTEGER REFERENCES pharmacy_managers(id),
  reviewed_at TIMESTAMP,
  is_current BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_prescription_status
    CHECK (verification_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  CONSTRAINT chk_prescription_filesize_pos CHECK (file_size > 0)
);

CREATE INDEX IF NOT EXISTS idx_prescription_docs_item ON prescription_documents (reservation_item_id);

-- 12. Inventory Logs
CREATE TABLE IF NOT EXISTS inventory_logs (
  id SERIAL PRIMARY KEY,
  inventory_id INTEGER NOT NULL REFERENCES pharmacy_inventory(id) ON DELETE CASCADE,
  pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id),
  medicine_id INTEGER NOT NULL REFERENCES medicines(id),
  reservation_id INTEGER REFERENCES reservations(id),
  action_type TEXT NOT NULL,
  quantity_change INTEGER NOT NULL DEFAULT 0,
  reserved_change INTEGER NOT NULL DEFAULT 0,
  quantity_before INTEGER NOT NULL,
  quantity_after INTEGER NOT NULL,
  reserved_before INTEGER NOT NULL,
  reserved_after INTEGER NOT NULL,
  actor_role TEXT NOT NULL,
  actor_id INTEGER,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_logs_pharmacy ON inventory_logs (pharmacy_id, created_at);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_inventory ON inventory_logs (inventory_id);

-- 13. Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  recipient_role TEXT NOT NULL,
  recipient_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  reference_type TEXT,
  reference_id INTEGER,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_notifications_role
    CHECK (recipient_role IN ('CUSTOMER', 'PHARMACY_MANAGER', 'ADMIN'))
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient
  ON notifications (recipient_role, recipient_id, is_read);
