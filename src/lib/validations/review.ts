import { z } from "zod";

export const submitReviewSchema = z.object({
  productId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(10).max(2000),
});

export type SubmitReviewInput = z.infer<typeof submitReviewSchema>;
