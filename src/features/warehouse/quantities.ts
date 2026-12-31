import { z } from 'zod';

/** Quantities stay as typed text until sent, so an empty box is "not counted", never zero. */
export const quantitySchema = z
  .string()
  .trim()
  .min(1, 'Enter a quantity, or 0.')
  .regex(/^\d{1,6}$/, 'Enter a whole number.');

export const totalUnits = (lines: Array<{ quantity: number }>) => lines.reduce((sum, line) => sum + line.quantity, 0);
