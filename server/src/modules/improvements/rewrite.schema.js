import { z } from 'zod';
export const rewriteSchema = z.object({ suggestion: z.string().min(1).max(1500) }).strict();
