import { sql } from "drizzle-orm";
import type { Db } from "#/db/with-db.server";
import { attrsToRecord, pickImage } from "#/lib/variant-match";
import {
  flattenImage,
  imageWith,
  toCardImage,
  type ProductImage,
} from "./images";

// Strip FTS5-special characters before tokenizing. We rebuild the MATCH
// expression ourselves, wrapping each token in quotes + suffixing `*`,
// so anything the tokenizer could otherwise interpret as syntax becomes
// whitespace first.
const FTS_SPECIALS = /["*():]/g;

export function buildFtsMatch(raw: string): string | null {
  const cleaned = raw.replace(FTS_SPECIALS, " ").trim().toLowerCase();
  if (!cleaned) return null;
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;
  return tokens.map((t) => `"${t}"*`).join(" AND ");
}

export type SearchProductCard = {
  id: string;
  name: string;
  slug: string;
  card: ReturnType<typeof toCardImage>;
  price: string;
  sku: string;
};

export type SearchProductsResult = { products: SearchProductCard[] };

export async function searchProductsImpl(
  db: Db,
  input: { q: string; limit?: number },
): Promise<SearchProductsResult> {
  const limit = input.limit ?? 8;
  const match = buildFtsMatch(input.q);
  if (!match) return { products: [] };

  const idRows = await db.all<{ product_id: string }>(sql`
    SELECT product_id
    FROM products_fts
    WHERE products_fts MATCH ${match}
    ORDER BY bm25(products_fts)
    LIMIT ${limit}
  `);
  const ids = idRows.map((r) => r.product_id);
  if (ids.length === 0) return { products: [] };

  const rawProducts = await db.query.products.findMany({
    columns: { id: true, name: true, slug: true },
    where: { id: { in: ids } },
    with: {
      frontVariant: {
        columns: { id: true, sku: true, price: true },
        with: {
          attributes: {
            columns: {
              attributeName: true,
              valueText: true,
              valueBoolean: true,
              valueNumeric: true,
            },
          },
        },
      },
      images: { with: imageWith },
    },
  });

  const byId = new Map(rawProducts.map((p) => [p.id, p]));
  const ordered = ids
    .map((id) => byId.get(id))
    .filter((p): p is (typeof rawProducts)[number] => Boolean(p));

  const products = ordered.map((p) => {
    const images = p.images.map(
      flattenImage as (i: (typeof p.images)[number]) => ProductImage,
    );
    const card = toCardImage(
      pickImage(images, "hero", attrsToRecord(p.frontVariant.attributes)),
    );
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      card,
      price: p.frontVariant.price,
      sku: p.frontVariant.sku,
    };
  });

  return { products };
}
