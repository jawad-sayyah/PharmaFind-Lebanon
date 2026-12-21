import { Router } from 'express';
import { checkDatabaseConnection } from '../db/index.ts';
import openApiRouter from '../docs/openapi.ts';
import adminRoutes from '../models/admins/adminRoutes.ts';
import inventoryLogRoutes from '../models/inventory_logs/inventoryLogRoutes.ts';
import medicineCategoryRoutes from '../models/medicine_categories/medicineCategoryRoutes.ts';
import medicineRoutes from '../models/medicines/medicineRoutes.ts';
import notificationRoutes from '../models/notifications/notificationRoutes.ts';
import pharmacyRoutes from '../models/pharmacies/pharmacyRoutes.ts';
import pharmacyHourRoutes from '../models/pharmacy_hours/pharmacyHourRoutes.ts';
import pharmacyInventoryRoutes from '../models/pharmacy_inventory/pharmacyInventoryRoutes.ts';
import pharmacyManagerRoutes from '../models/pharmacy_managers/pharmacyManagerRoutes.ts';
import prescriptionDocumentRoutes from '../models/prescription_documents/prescriptionDocumentRoutes.ts';
import reservationItemRoutes from '../models/reservation_items/reservationItemRoutes.ts';
import reservationRoutes from '../models/reservations/reservationRoutes.ts';
import userRoutes from '../models/users/userRoutes.ts';

const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'PharmaFind Lebanon' });
});

apiRouter.get('/health/db', async (_req, res) => {
  const connected = await checkDatabaseConnection();
  res.status(connected ? 200 : 503).json({
    ok: connected,
    database: connected ? 'connected' : 'unavailable',
  });
});

apiRouter.use(userRoutes);
apiRouter.use(pharmacyManagerRoutes);
apiRouter.use(adminRoutes);
apiRouter.use(pharmacyRoutes);
apiRouter.use(pharmacyHourRoutes);
apiRouter.use(medicineCategoryRoutes);
apiRouter.use(medicineRoutes);
apiRouter.use(pharmacyInventoryRoutes);
apiRouter.use(inventoryLogRoutes);
apiRouter.use(reservationRoutes);
apiRouter.use(reservationItemRoutes);
apiRouter.use(prescriptionDocumentRoutes);
apiRouter.use(notificationRoutes);
apiRouter.use(openApiRouter);

export default apiRouter;
