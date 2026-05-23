import { z } from "zod";

const collectionPageSortValuesSchema = z
    .enum(["featured", "rating", "price-asc", "price-desc"])
    .catch("featured");

export type CollectionPageSortValue = z.infer<typeof collectionPageSortValuesSchema>;

// Loose schema: `sort` is validated as an enum (with fallback). All other
// keys (filter attribute names like `colorFamily`, `priceMin`, …) are
// passed through as strings and interpreted server-side against the
// category's actual filter defs. Array-valued keys are also accepted —
// some routers emit ?k=a&k=b instead of ?k=a,b.
const collectionPageSearchSchema = z
  .object({
    sort: collectionPageSortValuesSchema,
  })
  .catchall(
    z
      .union([
        z.string(),
        z.array(z.string()),
        // TanStack Router auto-coerces `?k=true` to boolean true on its way
        // through validateSearch; accept it here and normalize downstream.
        z.boolean(),
      ])
      .optional(),
  );

export type CollectionPageSearch = z.infer<typeof collectionPageSearchSchema>;

export { collectionPageSearchSchema };
