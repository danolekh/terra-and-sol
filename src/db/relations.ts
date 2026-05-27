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
    }),
    images: r.many.categoryImages({
        from: r.categories.id,
        to: r.categoryImages.categoryId,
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
    reviews: r.many.reviews({
        from: r.products.id,
        to: r.reviews.productId,
    }),
},
variants: {
    product: r.one.products({
        from: r.variants.productId,
        to: r.products.id,
        optional: false,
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
    categoryUsages: r.many.categoryImages({
        from: r.mediaAssets.id,
        to: r.categoryImages.mediaAssetId,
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
categoryImages: {
    category: r.one.categories({
        from: r.categoryImages.categoryId,
        to: r.categories.id,
        optional: false,
    }),
    asset: r.one.mediaAssets({
        from: r.categoryImages.mediaAssetId,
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
carts: {
    items: r.many.cartItems({
        from: r.carts.id,
        to: r.cartItems.cartId,
    }),
},
cartItems: {
    cart: r.one.carts({
        from: r.cartItems.cartId,
        to: r.carts.id,
        optional: false,
    }),
    variant: r.one.variants({
        from: r.cartItems.variantId,
        to: r.variants.id,
        optional: false,
    }),
},
users: {
    sessions: r.many.sessions({
        from: r.users.id,
        to: r.sessions.userId,
    }),
    reviews: r.many.reviews({
        from: r.users.id,
        to: r.reviews.userId,
    }),
    favorites: r.many.favorites({
        from: r.users.id,
        to: r.favorites.userId,
    }),
    orders: r.many.orders({
        from: r.users.id,
        to: r.orders.userId,
    }),
    addresses: r.many.addresses({
        from: r.users.id,
        to: r.addresses.userId,
    }),
    emailPreferences: r.one.emailPreferences({
        from: r.users.id,
        to: r.emailPreferences.userId,
    }),
},
addresses: {
    user: r.one.users({
        from: r.addresses.userId,
        to: r.users.id,
        optional: false,
    }),
},
emailPreferences: {
    user: r.one.users({
        from: r.emailPreferences.userId,
        to: r.users.id,
        optional: false,
    }),
},
sessions: {
    user: r.one.users({
        from: r.sessions.userId,
        to: r.users.id,
        optional: false,
    }),
},
reviews: {
    product: r.one.products({
        from: r.reviews.productId,
        to: r.products.id,
        optional: false,
    }),
    user: r.one.users({
        from: r.reviews.userId,
        to: r.users.id,
        optional: false,
    }),
},
favorites: {
    user: r.one.users({
        from: r.favorites.userId,
        to: r.users.id,
        optional: false,
    }),
    product: r.one.products({
        from: r.favorites.productId,
        to: r.products.id,
        optional: false,
    }),
},
orders: {
    user: r.one.users({
        from: r.orders.userId,
        to: r.users.id,
        optional: false,
    }),
    items: r.many.orderItems({
        from: r.orders.id,
        to: r.orderItems.orderId,
    }),
},
orderItems: {
    order: r.one.orders({
        from: r.orderItems.orderId,
        to: r.orders.id,
        optional: false,
    }),
    variant: r.one.variants({
        from: r.orderItems.variantId,
        to: r.variants.id,
    }),
},
}))

export {relations};
