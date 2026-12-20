import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodType } from 'zod';
import { AppError } from './errorHandler.ts';

export function validateBody<T>(schema: ZodType<T>, fallbackMessage = 'Invalid request payload'): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(400, parsed.error.issues[0]?.message || fallbackMessage));
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function parsePositiveIntId(raw: unknown, label = 'ID'): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, `Invalid ${label}`);
  }
  return id;
}

export function validatePositiveIntParam(paramName = 'id', label = 'ID'): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      parsePositiveIntId(req.params[paramName], label);
      next();
    } catch (err) {
      next(err);
    }
  };
}
