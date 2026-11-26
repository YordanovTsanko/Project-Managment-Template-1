import { z } from 'zod';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Must be a hex color like #5b5bd6');

/** Accepts ISO date strings (or null to clear). */
export const optionalDate = z
  .union([z.iso.datetime({ offset: true }), z.iso.date(), z.null()])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === null ? null : new Date(v)));

export const pagination = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

export const searchString = z.string().trim().max(100).optional();

export const idParam = (name: string) => z.object({ [name]: objectId });

/** "a,b,c" → ["a","b","c"] (Express 5's simple query parser does not build arrays from brackets). */
export const csvList = <T extends z.ZodType<unknown, string>>(item: T, max = 20) =>
  z
    .string()
    .max(1000)
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    )
    .pipe(z.array(item).max(max));
