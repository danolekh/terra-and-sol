import {
  pgTable,
  serial,
  uuid,
  integer,
  text,
  unique,
  index,
} from "drizzle-orm/pg-core";
import { artisans } from "./artisans";

// Free-text Q&A pairs per artisan. Ordered by `position` so the seeded
// order shows up consistently. The artisan page hides this section
// entirely when the array is empty.
export const artisanQa = pgTable(
  "artisan_qa",
  {
    id: serial("id").primaryKey(),
    artisanId: uuid("artisan_id")
      .references(() => artisans.id, { onDelete: "cascade" })
      .notNull(),
    position: integer("position").notNull(),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
  },
  (t) => [
    unique("artisan_qa_position").on(t.artisanId, t.position),
    index("artisan_qa_artisan_idx").on(t.artisanId),
  ],
);

export type ArtisanQa = typeof artisanQa.$inferSelect;
export type NewArtisanQa = typeof artisanQa.$inferInsert;
