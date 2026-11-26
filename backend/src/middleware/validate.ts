import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

interface Schemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * Validates and *replaces* request input with the parsed result.
 * Because schemas are strict objects, unknown keys are stripped — this is the
 * primary defence against mass assignment and operator injection ({"$gt": ""}).
 */
export const validate =
  (schemas: Schemas): RequestHandler =>
  (req, _res, next) => {
    if (schemas.params) {
      const parsed = schemas.params.parse(req.params) as Record<string, string>;
      Object.defineProperty(req, 'params', { value: parsed, writable: true, configurable: true, enumerable: true });
    }
    if (schemas.query) {
      const parsed = schemas.query.parse(req.query);
      // Express 5 exposes req.query through a getter; shadow it with the parsed value.
      Object.defineProperty(req, 'query', { value: parsed, writable: true, configurable: true, enumerable: true });
    }
    if (schemas.body) {
      req.body = schemas.body.parse(req.body ?? {});
    }
    next();
  };
