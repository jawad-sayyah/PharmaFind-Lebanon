# PharmaFind Lebanon — Postman Setup & Testing

This folder contains ready-to-use Postman configuration and API tests for the PharmaFind Lebanon backend.

## Files
- `PharmaFind-Lebanon.postman_collection.json` — Complete Postman Collection v2.1 organized across all API modules plus a dedicated **Security & RBAC Tests** folder.
- `PharmaFind-Lebanon.postman_environment.json` — Local environment template (`http://localhost:3000`) with placeholder credentials and auto-populated token/ID variables.

## Import into Postman
1. Open **Postman** and click **Import**.
2. Select both `PharmaFind-Lebanon.postman_collection.json` and `PharmaFind-Lebanon.postman_environment.json`.
3. Choose **PharmaFind Lebanon (Local)** as your active environment in the top-right selector.
4. Set `customerPassword`, `managerPassword`, `adminEmail`, and `adminPassword` in your local environment (do not commit real passwords).

## Recommended Run Order
1. **1. Health & Docs** — Confirms `/api/health`, `/api/health/db`, and `/api/docs.json`.
2. **2. Auth** — Registers/logs in Customer, Pharmacy Manager, and Admin and automatically stores `customerToken`, `managerToken`, and `adminToken`.
3. **3–8. Functional Modules** — Automatically captures `categoryId`, `medicineId`, `pharmacyId`, `inventoryId`, and `reservationId` as requests run.
4. **9. Security & RBAC Tests** — Verifies `401` on unauthenticated calls, `403` on admin self-registration and customer-to-admin access, and `400` on unsupported roles or invalid query IDs.

## Running with Newman CLI
```bash
npx newman run backend/postman/PharmaFind-Lebanon.postman_collection.json \
  -e backend/postman/PharmaFind-Lebanon.postman_environment.json
```
