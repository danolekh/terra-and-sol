# Project Azulejo — Seeding Protocol

This file is loaded into every claude-code session. The seeding workflow is
specific enough that re-deriving it from the code every time wastes context;
the rules below are stable.

## Seeding a category

The unit of work is **"add N new products to category X"** — never replace
or wipe. The DB enforces uniqueness on `categories.slug`, `products.slug`,
`variants.sku`, and `(product|variant)_attributes(*, attributeName)`. The
seed scripts use upserts; re-runs are safe.

### When the user asks for new products in an existing category

1. **Read** `scripts/seed-<category>.ts`. The `PRODUCTS` array there is the
   authoritative intended state for that category.
2. **Run** `npm run db:inspect <category-slug>`. The output lists existing
   product slugs, SKU prefixes, and every variant- and product-axis value
   already used (colors, finishes, materials, techniques). Treat the union
   of (1) and (2) as the "do not duplicate" list.
3. **Append** N new `ProductDef` entries to the in-file `PRODUCTS` array.
   Every new product must have:
   - A `name` whose slug (via the existing `slugify` helper) is not in the
     do-not-duplicate list
   - An SKU prefix (from the `skuPrefixFor` overrides map) not in the list
   - Color/finish/glaze values not previously used in this category
4. **Add an `imageBundle`** per new product (see "Image bundles" below).
5. **Run** `npm run db:seed:<category>`. The seed upserts everything and
   rewrites `products/<category-slug>/manifest.json` from the full
   `PRODUCTS` array.

Never delete or rename existing entries in `PRODUCTS` when adding new ones —
that breaks the upsert invariant. To genuinely retire a product, ask the
user first.

### When the user asks for a brand-new category

1. Confirm no `scripts/seed-<category>.ts` exists yet.
2. Copy `scripts/seed-bowls.ts` as the structural template. Replace the
   category-attribute list, products, and image bundles.
3. Add `db:seed:<category>` to `package.json` scripts.

## Image bundles

The image granularity is **per-axis, not per-variant** — typically one
hero/detail/swatch image per *color*, shared across sizes via
`productImageFilters({ color })`. Sizes do not get their own images.

A standard `ImageBundle` produces **10 slots per product**:

- 3 × hero (one per color, filtered by color)
- 3 × detail (one per color, filtered by color)
- 1 × lifestyle (no filter; applies to all variants)
- 3 × swatch (one per color, filtered by color)

The seed-bowls.ts file is the reference: the `HPSB_BUNDLE`, `RTB_BUNDLE`,
and `SSB_BUNDLE` constants show the full shape.

### Prompt structure

Every product's image bundle uses:

- A universal `STYLE_BLOCK` (defined once at the top of the seed script and
  applied to every image via the `[STYLE]` placeholder).
- A per-product `basePrompt` with `{{VIEW}}` and one per-product variation
  placeholder (`{{DECORATION}}` / `{{FINISH}}` / `{{GLAZE}}`).
- A per-product `swatchTemplate` with `{{SWATCH_VARIATION}}`.
- A standalone `lifestyle.prompt` that doesn't share the base template (its
  composition is editorial, not catalog).

The `assemble(template, vars)` helper does the substitution at manifest-
write time, so the manifest's `prompt` fields are fully self-contained.

### Slot IDs

Slot IDs are kebab-case and double as filenames. Pattern:

- `<role>` for unfiltered images: `lifestyle`
- `<role>-<filter-value>` for filtered images: `hero-indigo-bloom`,
  `swatch-charcoal-speckle`

The color portion comes from `slugify(color)`. Strict case-sensitive
matching with files on disk — `Indigo Bloom` → `indigo-bloom`.

## Manifest contract

`products/<category-slug>/manifest.json` is the handoff to the image-
generation step and the ingest CLI. Schema is in
`scripts/lib/seed-manifest.ts`; the `writeManifest` function validates with
Zod before writing.

The ingest CLI (`npm run ingest:images <category>`) reads the manifest,
looks for files in `products/<category-slug>/<product-slug>/<slot_id>.<ext>`,
and POSTs each to the upload-server with all metadata pre-filled. After a
successful upload, the file is renamed `*.uploaded.*` so re-runs skip it.

## Quick reference

```
npm run db:inspect                  # list categories with product counts
npm run db:inspect <slug>           # detailed view (slugs, SKU prefixes, colors)
npm run db:inspect artisans         # detailed view of all seeded artisans
npm run db:seed:<category>          # upsert + rewrite manifest
npm run db:seed:artisans            # upsert artisans + hours + q&a + product links; writes artisans/manifest.json
npm run upload:dev                  # start upload-server (port 3001) — needed by both flows below
npm run generate:images <category>  # automated: drives chatgpt.com via the Tampermonkey userscript
npm run generate:images artisans    # same flow for the artisan scope
npm run ingest:images <category>    # manual fallback: POST already-on-disk files to upload-server
npm run ingest:images artisans      # manual fallback for the artisan scope
```

`artisans` is a valid scope for `generate:images`, `ingest:images`, and
`db:inspect`. The image-generation flow is identical — type `artisans` into
the userscript panel instead of a category slug.

Schema is in `src/db/schema/`. The upload-server endpoint that ingest
targets is `POST /api/upload` in `scripts/upload-server/index.ts`.

## Image generation

The automated path (`npm run generate:images <category>`) requires:

1. `npm run upload:dev` running in another terminal.
2. The Tampermonkey userscript at `userscripts/azulejo-chatgpt.user.js`
   installed in the browser (one-time setup — see `userscripts/README.md`).
3. `https://chatgpt.com` open with the floating Azulejo panel visible.
   Type the category slug, click **Start**, walk away.

The userscript posts each generated image back to the upload-server's
`/api/queue/complete`, which saves it to
`products/<category>/<product>/<slot_id>.<ext>` and then runs the same
ingest path as the manual flow. Files end up renamed to
`<slot_id>.uploaded.<ext>` as the idempotency marker, so re-runs of
either path skip them automatically.

The manual `ingest:images` path is still supported as a fallback for when
the userscript can't get past a particular prompt — drop the image into
the product directory by hand and re-run ingest.

## What stays manual

- **Curation taste calls** — color names, prompt phrasing, lifestyle
  composition — should stay with the user/model in conversation, not be
  hardcoded into a generator.
