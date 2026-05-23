import { createServerFn } from "@tanstack/react-start";
import * as z from "zod";
import { withDb } from "#/db/with-db.server";
import { searchProductsImpl } from "./search-impl";

export type { SearchProductCard, SearchProductsResult } from "./search-impl";

export const searchProducts = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({
      q: z.string().trim().min(1).max(80),
      limit: z.number().int().min(1).max(20).optional().default(8),
    }),
  )
  .handler(({ data }) => withDb((db) => searchProductsImpl(db, data)));
