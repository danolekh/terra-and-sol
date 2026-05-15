import { z } from "zod";

const collectionPageSortValuesSchema = z
    .enum(["featured", "newest", "price-asc", "price-desc"])
    .catch("featured");

export type CollectionPageSortValue = z.infer<typeof collectionPageSortValuesSchema>;

const collectionPageSearchSchema = z.object({
  sort: collectionPageSortValuesSchema,
});

export { collectionPageSearchSchema }