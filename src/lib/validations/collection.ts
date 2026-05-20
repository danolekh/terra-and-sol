import { z } from "zod";

const collectionPageSortValuesSchema = z
    .enum(["featured", "newest", "price-asc", "price-desc"])
    .catch("featured");

export type CollectionPageSortValue = z.infer<typeof collectionPageSortValuesSchema>;

// `f` stays a string in the URL contract (router infers navigate({search})'s
// input from this). Parse it via parseFilterParam at the read site.
const collectionPageSearchSchema = z.object({
  sort: collectionPageSortValuesSchema,
  f: z.string().optional(),
});

export { collectionPageSearchSchema }