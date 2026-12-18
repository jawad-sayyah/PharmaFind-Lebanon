import { Router } from 'express';

const router = Router();

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'PharmaFind Lebanon REST API',
    version: '1.0.0',
    description:
      'Medicine availability search, cross-pharmacy price comparison, interactive pharmacy discovery, and pickup-only reservation platform across Lebanon.',
  },
  servers: [{ url: '/api', description: 'API Base Path' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT / Firebase ID Token',
      },
    },
  },
  paths: {
    '/auth/register': { post: { summary: 'Register Customer or Pharmacy Manager', tags: ['Auth'] } },
    '/auth/login': { post: { summary: 'Authenticate account and receive JWT', tags: ['Auth'] } },
    '/auth/logout': { post: { summary: 'Clear session cookie', tags: ['Auth'] } },
    '/auth/me': { get: { summary: 'Get authenticated actor profile', security: [{ bearerAuth: [] }], tags: ['Auth'] } },
    '/users/profile': {
      get: { summary: 'Get customer profile', security: [{ bearerAuth: [] }], tags: ['Customer'] },
      put: { summary: 'Update customer profile', security: [{ bearerAuth: [] }], tags: ['Customer'] },
    },
    '/pharmacy-managers/profile': {
      get: { summary: 'Get pharmacy manager profile', security: [{ bearerAuth: [] }], tags: ['Pharmacy Manager'] },
      put: { summary: 'Update pharmacy manager profile', security: [{ bearerAuth: [] }], tags: ['Pharmacy Manager'] },
    },
    '/pharmacies': {
      get: { summary: 'List approved pharmacies with optional geo/medicine filters', tags: ['Pharmacies'] },
      post: { summary: 'Register a new pharmacy for admin approval', security: [{ bearerAuth: [] }], tags: ['Pharmacies'] },
    },
    '/pharmacies/{id}': {
      get: { summary: 'Get pharmacy details and working hours', tags: ['Pharmacies'] },
      put: { summary: 'Update owned pharmacy profile', security: [{ bearerAuth: [] }], tags: ['Pharmacies'] },
    },
    '/pharmacies/{id}/hours': {
      put: { summary: 'Update pharmacy 7-day working hours', security: [{ bearerAuth: [] }], tags: ['Pharmacies'] },
    },
    '/pharmacies/{id}/approve': { post: { summary: 'Admin approve pharmacy', security: [{ bearerAuth: [] }], tags: ['Admin'] } },
    '/pharmacies/{id}/reject': { post: { summary: 'Admin reject pharmacy', security: [{ bearerAuth: [] }], tags: ['Admin'] } },
    '/pharmacies/{id}/suspend': { post: { summary: 'Admin suspend pharmacy', security: [{ bearerAuth: [] }], tags: ['Admin'] } },
    '/medicine-categories': {
      get: { summary: 'List active medicine categories', tags: ['Catalog'] },
      post: { summary: 'Create medicine category (Admin)', security: [{ bearerAuth: [] }], tags: ['Admin'] },
    },
    '/medicines': {
      get: { summary: 'Search and filter medicines with price/stock aggregates', tags: ['Catalog'] },
      post: { summary: 'Create catalog medicine (Admin)', security: [{ bearerAuth: [] }], tags: ['Admin'] },
    },
    '/medicines/{id}': {
      get: { summary: 'Get medicine details and cross-pharmacy price offers', tags: ['Catalog'] },
      put: { summary: 'Update catalog medicine (Admin)', security: [{ bearerAuth: [] }], tags: ['Admin'] },
    },
    '/inventory': {
      get: { summary: 'Get manager pharmacy inventory', security: [{ bearerAuth: [] }], tags: ['Inventory'] },
      post: { summary: 'Add medicine listing to pharmacy inventory', security: [{ bearerAuth: [] }], tags: ['Inventory'] },
    },
    '/inventory/{id}': {
      put: { summary: 'Update stock quantity, unit price, or availability', security: [{ bearerAuth: [] }], tags: ['Inventory'] },
    },
    '/inventory/{id}/logs': {
      get: { summary: 'Get audit logs for an inventory item', security: [{ bearerAuth: [] }], tags: ['Inventory'] },
    },
    '/reservations': {
      get: { summary: 'List reservations scoped to authenticated role', security: [{ bearerAuth: [] }], tags: ['Reservations'] },
      post: { summary: 'Create atomic pickup reservation with optional prescription uploads', security: [{ bearerAuth: [] }], tags: ['Reservations'] },
    },
    '/reservations/{id}': {
      get: { summary: 'Get reservation detail with items and document statuses', security: [{ bearerAuth: [] }], tags: ['Reservations'] },
    },
    '/reservations/{id}/cancel': { post: { summary: 'Cancel reservation and release reserved stock', security: [{ bearerAuth: [] }], tags: ['Reservations'] } },
    '/reservations/{id}/confirm': { post: { summary: 'Confirm reservation after all required documents are approved', security: [{ bearerAuth: [] }], tags: ['Reservations'] } },
    '/reservations/{id}/reject': { post: { summary: 'Reject reservation and release stock', security: [{ bearerAuth: [] }], tags: ['Reservations'] } },
    '/reservations/{id}/ready': { post: { summary: 'Mark reservation ready for pickup', security: [{ bearerAuth: [] }], tags: ['Reservations'] } },
    '/reservations/{id}/pickup': { post: { summary: 'Confirm customer pickup and deduct physical stock', security: [{ bearerAuth: [] }], tags: ['Reservations'] } },
    '/prescriptions/upload': { post: { summary: 'Upload replacement document for rejected prescription', security: [{ bearerAuth: [] }], tags: ['Prescriptions'] } },
    '/prescriptions/{id}/download': { get: { summary: 'Authorized private download of prescription document', security: [{ bearerAuth: [] }], tags: ['Prescriptions'] } },
    '/prescriptions/{id}/review': { post: { summary: 'Approve or reject prescription document', security: [{ bearerAuth: [] }], tags: ['Prescriptions'] } },
    '/notifications': { get: { summary: 'Get role-scoped notifications and unread count', security: [{ bearerAuth: [] }], tags: ['Notifications'] } },
    '/notifications/{id}/read': { patch: { summary: 'Mark notification as read', security: [{ bearerAuth: [] }], tags: ['Notifications'] } },
    '/admin/users': { get: { summary: 'List customer and pharmacy manager accounts', security: [{ bearerAuth: [] }], tags: ['Admin'] } },
    '/admin/pharmacies': { get: { summary: 'List all pharmacies for moderation', security: [{ bearerAuth: [] }], tags: ['Admin'] } },
    '/admin/reports': { get: { summary: 'Get platform statistics and inventory logs', security: [{ bearerAuth: [] }], tags: ['Admin'] } },
  },
};

router.get('/docs.json', (_req, res) => {
  res.json(openApiSpec);
});

router.get('/docs', (_req, res) => {
  const pathsHtml = Object.entries(openApiSpec.paths)
    .map(([path, methods]) => {
      const items = Object.entries(methods)
        .map(
          ([method, meta]) =>
            `<div class="ep"><span class="method ${method}">${method.toUpperCase()}</span> <code>/api${path}</code> — <span>${(meta as { summary: string }).summary}</span></div>`,
        )
        .join('');
      return items;
    })
    .join('');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>PharmaFind Lebanon API Documentation</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 960px; margin: 40px auto; padding: 0 20px; color: #0f172a; background: #f8fafc; }
    h1 { margin-bottom: 4px; }
    p { color: #475569; margin-bottom: 24px; }
    .ep { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 8px; display: flex; gap: 12px; align-items: center; }
    .method { font-weight: 700; font-size: 12px; padding: 2px 8px; border-radius: 4px; min-width: 58px; text-align: center; }
    .get { background: #e0f2fe; color: #0369a1; }
    .post { background: #dcfce7; color: #15803d; }
    .put, .patch { background: #fef3c7; color: #b45309; }
    code { font-family: ui-monospace, monospace; font-size: 13px; font-weight: 600; }
  </style>
</head>
<body>
  <h1>PharmaFind Lebanon — OpenAPI 3.0 Reference</h1>
  <p>Machine-readable specification available at <a href="/api/docs.json">/api/docs.json</a></p>
  ${pathsHtml}
</body>
</html>`);
});

export default router;
