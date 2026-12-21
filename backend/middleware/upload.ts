import multer from 'multer';
import { getMaxUploadBytes } from '../utils/storage.ts';

export const prescriptionSingleUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: getMaxUploadBytes(), files: 1 },
}).single('file');

export const reservationMultiUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: getMaxUploadBytes(), files: 12 },
}).any();
