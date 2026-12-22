import fs from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

export const PRIVATE_UPLOAD_DIR = path.resolve(currentDir, '..', 'UploadsFiles');

export function ensurePrivateUploadDir(): void {
  if (!fs.existsSync(PRIVATE_UPLOAD_DIR)) {
    fs.mkdirSync(PRIVATE_UPLOAD_DIR, { recursive: true });
  }
}

export function resolvePrivateUploadPath(storedFilename: string): string {
  const safeBase = path.basename(storedFilename);
  const resolved = path.resolve(PRIVATE_UPLOAD_DIR, safeBase);
  if (!resolved.startsWith(PRIVATE_UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid private file path');
  }
  return resolved;
}

export function getMaxUploadBytes(): number {
  const mb = Number(process.env['UPLOAD_MAX_SIZE_MB']);
  const validMb = Number.isFinite(mb) && mb > 0 ? mb : 5;
  return validMb * 1024 * 1024;
}
