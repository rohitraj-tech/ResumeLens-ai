import { z } from 'zod';
const short = z.string().trim().min(1).max(120);
const quote = z.string().max(500);
export const outputSchema = z
  .object({
    resumeSkills: z.array(z.object({ skill: short, quote: quote.min(1) }).strict()).max(40),
    requirements: z
      .array(
        z
          .object({
            skill: short,
            importance: z.enum(['required', 'preferred', 'uncertain']),
            jobQuote: quote.min(1),
            match: z.enum(['direct', 'related', 'missing', 'uncertain']),
            resumeQuote: quote
          })
          .strict()
      )
      .max(40),
    experience: z
      .array(z.object({ quote: quote.min(1), relevance: z.string().max(300) }).strict())
      .max(12),
    unsupportedClaims: z
      .array(z.object({ claim: short, reason: z.string().max(300) }).strict())
      .max(12)
  })
  .strict();
