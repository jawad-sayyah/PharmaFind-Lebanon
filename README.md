# PharmaFind Lebanon

Medicine availability search, cross-pharmacy price comparison, interactive pharmacy discovery, and pickup-only reservation platform across Lebanon.

## Scope & Architecture
- **Pickup Only**: Reservations hold physical pharmacy inventory for in-store pickup only. No online payments, no delivery, and no automated medical advice.
- **Stack**: PostgreSQL 17 (`pg`), Express.js, React + TypeScript, Tailwind CSS, Leaflet interactive map, JWT authentication (`HttpOnly` cookie + Bearer header).
- **Project Structure**:
  - `frontend/` — React + Vite client application
  - `backend/` — Express REST API, `db/` (PostgreSQL pool, SQL schema, row mappers, initializer, seed), `models/` (13 per-table controller/routes/repository/service modules), `middleware/`, `docs/`, `utils/`, `test/`, `Dockerfile`, and `docker-compose.yaml`
  - `package2.json` — Backend-only dependencies and scripts

## How to Get the Project Running Locally

### Prerequisites
- **Node.js 22+** and **npm**
- **Docker Desktop** (or Docker Engine with Docker Compose)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (if not already present) and replace the placeholder credentials with your own local values:
```bash
cp .env.example .env
```

Database configuration in `.env`:
```env
POSTGRES_USER=pharmafind_user
POSTGRES_PASSWORD=your_password
POSTGRES_DB=pharmafind_db
POSTGRES_PORT=5433
DATABASE_URL=postgresql://pharmafind_user:your_password@localhost:5433/pharmafind_db
```
Make sure the username, password, port, and database name in `DATABASE_URL` match the `POSTGRES_*` values above.

### 3. Start PostgreSQL with Docker
Start the PostgreSQL 17 container defined in `backend/docker-compose.yaml`:
```bash
docker compose --env-file .env -f backend/docker-compose.yaml up -d
```

Check that the container is healthy:
```bash
docker compose --env-file .env -f backend/docker-compose.yaml ps
```

### 4. Initialize the Database Schema & Seed Data
Create all 13 tables from `backend/db/schema.sql` in PostgreSQL and load the initial catalog and pharmacy seed data:
```bash
npm run db:init
npm run db:seed
```
*(The server also runs the idempotent seed check automatically on startup when the database is reachable.)*

To seed a development customer, set `DEV_CUSTOMER_EMAIL` and `DEV_CUSTOMER_PASSWORD` in `.env` (and optionally `DEV_CUSTOMER_FULL_NAME`). This account is not seeded in production.

### 5. Run the Application
Start the Express backend + Vite frontend dev server on port `3000`:
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

To run the production build instead:
```bash
npm run build
NODE_ENV=production npm run start
```

### 6. First-Time Admin Account
When `ADMIN_PASSCODE` is not set, open **Sign In** and click **Claim Admin** to create the initial administrator account, or register a Customer / Pharmacy Manager account directly.

### 7. Verify Everything Works
```bash
# Run backend test suite
npm test

# TypeScript typecheck
npm run lint

# Check API & database health (while server is running)
curl http://localhost:3000/api/health
curl http://localhost:3000/api/health/db
```

### Stopping Docker
```bash
# Stop database (keeps data in pgdata volume)
docker compose --env-file .env -f backend/docker-compose.yaml down

# Stop and wipe database volume (fresh reset)
docker compose --env-file .env -f backend/docker-compose.yaml down -v
```

## Database Schema (13 Tables)
Defined in `backend/db/schema.sql`, with TypeScript row interfaces and mappers in `backend/db/schema.ts`:
`users`, `pharmacy_managers`, `admins`, `pharmacies`, `pharmacy_hours`, `medicine_categories`, `medicines`, `pharmacy_inventory`, `reservations`, `reservation_items`, `prescription_documents`, `inventory_logs`, `notifications`.

- `available_quantity` is derived as `quantity - reserved_quantity` with PostgreSQL `CHECK` constraints (`reserved_quantity >= 0`, `reserved_quantity <= quantity`, `quantity >= 0`).
- Reservations lock inventory rows via `SELECT ... FOR UPDATE` inside transactions and run an expiration sweep (`RESERVATION_EXPIRY_MINUTES`).
- Prescription uploads are stored privately in `backend/UploadsFiles/` and served only to authorized roles.

## Environment Variables Reference
See `.env.example`:
- **PostgreSQL & Docker**: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`, `DATABASE_URL`
- **Server**: `PORT`, `APP_URL`
- **Authentication & Admin**: `JWT_SECRET`, `JWT_EXPIRES_IN`, `ADMIN_EMAIL`, `ADMIN_PASSCODE`
- **Development seed account**: `DEV_CUSTOMER_EMAIL`, `DEV_CUSTOMER_PASSWORD`, `DEV_CUSTOMER_FULL_NAME`
- **Reservations & Uploads**: `RESERVATION_EXPIRY_MINUTES`, `UPLOAD_MAX_SIZE_MB`
- **Map Provider**: `VITE_MAP_PROVIDER`, `VITE_MAP_TILE_URL`, `VITE_MAP_ATTRIBUTION`

## Scripts
- `npm run dev` — Run Express + Vite development server on port `3000`
- `npm run build` — Build frontend bundle into `dist/`
- `npm run start` — Run production Express server (`tsx backend/server.ts`)
- `npm run db:init` — Create all 13 PostgreSQL tables from `backend/db/schema.sql`
- `npm run db:seed` — Seed initial catalog and pharmacies
- `npm run lint` — TypeScript typecheck
- `npm test` — Run backend test suite (`backend/test/*.test.ts`)

## API Documentation
- `/api/docs` (HTML reference)
- `/api/docs.json` (OpenAPI 3.0 JSON)
- `/api/health` (API health check)
- `/api/health/db` (PostgreSQL connectivity check)
