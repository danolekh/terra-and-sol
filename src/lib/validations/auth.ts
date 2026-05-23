import { z } from "zod";

// Email is normalised at the validation boundary (lower-cased + trimmed)
// so the `users.email` unique constraint catches case-collisions and a
// later `getUserByEmail` lookup doesn't have to do its own case folding.
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email()
  .max(254);

// 8-char floor matches the create-account placeholder copy ("At least 8
// characters"). 72-char ceiling future-proofs a possible bcrypt swap —
// scrypt doesn't care.
export const passwordSchema = z.string().min(8).max(72);

export const nameSchema = z.string().trim().min(1).max(50);

export const signInSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const signUpSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  firstName: nameSchema,
  lastName: nameSchema,
});

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
