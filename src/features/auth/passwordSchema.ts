import { z } from 'zod';
import { MIN_PASSWORD_LENGTH } from '@/src/app/config/access';

export const newPasswordFields = {
  password: z.string().min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`).max(128, 'Use 128 characters or fewer.'),
  confirm: z.string().min(1, 'Enter the new password again.'),
};
export const samePassword = (v: { password: string; confirm: string }) => v.password === v.confirm;
export const DIFFERENT = { path: ['confirm'], message: 'The two passwords are different.' };
