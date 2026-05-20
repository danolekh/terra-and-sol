import {defineRelations, sql} from 'drizzle-orm';
import * as schema from './schema'

const relations = defineRelations(schema, (r) => ({
categories: {
    parent: r.one.categories({
        from: r.categories.parentId,
        to: r.categories.id,
        alias: 'category_parent',
    }),
    children: r.many.categories({
        from: r.categories.id,
        to: r.categories.parentId,
        alias: 'category_children',
    }),
    products: r.many.products({
        from: r.categories.id,
        to: r.products.categoryId,
    }),
    attributes: r.many.categoryAttributes({
        from: r.categories.id,
        to: r.categoryAttributes.categoryId,
    })
},
products: {
    category: r.one.categories({
        from: r.products.categoryId,
        to: r.categories.id,
        optional: false,
    }),
    artisan: r.one.artisans({
        from: r.products.artisanId,
        to: r.artisans.id,
    }),
    variants: r.many.variants({
        from: r.products.id,
        to: r.variants.productId,
    }),
    frontVariant: r.one.variants({
        from: r.products.id,
        to: r.variants.productId,
        alias: 'front_variant',
        optional: false,
        where: {
            RAW: (variants) => sql`${variants.id} = (
                SELECT v2.id
                FROM ${schema.variants} v2
                WHERE v2.product_id = ${variants.productId}
                ORDER BY v2.price ASC, v2.id ASC
                LIMIT 1
            )`,
        },
    }),
    attributes: r.many.productAttributes({
        from: r.products.id,
        to: r.productAttributes.productId,
    }),
    images: r.many.productImages({
        from: r.products.id,
        to: r.productImages.productId,
    }),
},
variants: {
    product: r.one.products({
        from: r.variants.productId,
        to: r.products.id,
    }),
    attributes: r.many.variantAttributes({
        from: r.variants.id,
        to: r.variantAttributes.variantId,
    })
},
productImages: {
    product: r.one.products({
        from: r.productImages.productId,
        to: r.products.id,
        optional: false,
    }),
    asset: r.one.mediaAssets({
        from: r.productImages.mediaAssetId,
        to: r.mediaAssets.id,
        optional: false,
    }),
    filters: r.many.productImageFilters({
        from: r.productImages.id,
        to: r.productImageFilters.productImageId,
    }),
},
productImageFilters: {
    image: r.one.productImages({
        from: r.productImageFilters.productImageId,
        to: r.productImages.id,
        optional: false,
    }),
},
mediaAssets: {
    productUsages: r.many.productImages({
        from: r.mediaAssets.id,
        to: r.productImages.mediaAssetId,
    }),
    artisanUsages: r.many.artisanImages({
        from: r.mediaAssets.id,
        to: r.artisanImages.mediaAssetId,
    }),
},
artisans: {
    products: r.many.products({
        from: r.artisans.id,
        to: r.products.artisanId,
    }),
    images: r.many.artisanImages({
        from: r.artisans.id,
        to: r.artisanImages.artisanId,
    }),
    hours: r.many.artisanHours({
        from: r.artisans.id,
        to: r.artisanHours.artisanId,
    }),
    qa: r.many.artisanQa({
        from: r.artisans.id,
        to: r.artisanQa.artisanId,
    }),
},
artisanImages: {
    artisan: r.one.artisans({
        from: r.artisanImages.artisanId,
        to: r.artisans.id,
        optional: false,
    }),
    asset: r.one.mediaAssets({
        from: r.artisanImages.mediaAssetId,
        to: r.mediaAssets.id,
        optional: false,
    }),
},
artisanHours: {
    artisan: r.one.artisans({
        from: r.artisanHours.artisanId,
        to: r.artisans.id,
        optional: false,
    }),
},
artisanQa: {
    artisan: r.one.artisans({
        from: r.artisanQa.artisanId,
        to: r.artisans.id,
        optional: false,
    }),
},
}))

export {relations};
