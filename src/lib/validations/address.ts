import { z } from "zod";

const trimMin = (max: number) =>
  z.string().trim().min(1).max(max);

export const addressSchema = z.object({
  label: trimMin(60),
  name: trimMin(120),
  line1: trimMin(200),
  line2: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : null)),
  city: trimMin(120),
  region: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v ? v : null)),
  postalCode: trimMin(20),
  // ISO 3166-1 alpha-2. Uppercased for stable comparisons.
  countryCode: z
    .string()
    .trim()
    .length(2)
    .transform((v) => v.toUpperCase()),
  phone: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => (v ? v : null)),
  isDefault: z.boolean().default(false),
});

export type AddressInput = z.infer<typeof addressSchema>;
