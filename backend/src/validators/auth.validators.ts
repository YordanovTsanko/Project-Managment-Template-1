import { z } from 'zod';

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[a-z]/i, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

const email = z.email('Enter a valid email address').trim().toLowerCase().max(254);
const name = z.string().trim().min(2, 'Name must be at least 2 characters').max(80);

export const registerSchema = z.strictObject({ name, email, password });
export const loginSchema = z.strictObject({ email, password: z.string().min(1, 'Password is required').max(200) });

export const updateProfileSchema = z.strictObject({
  name: name.optional(),
  jobTitle: z.string().trim().max(80).optional(),
  bio: z.string().trim().max(500).optional(),
});

export const changePasswordSchema = z
  .strictObject({
    currentPassword: z.string().min(1, 'Current password is required').max(200),
    newPassword: password,
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    path: ['newPassword'],
    message: 'New password must be different from the current password',
  });
