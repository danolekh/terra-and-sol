import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { getProductData } from "#/lib/loaders";
import { variantSkuPath } from "#/lib/variant-match";

// Bare-URL PDP route: /product/<slug> (no sku in the URL).
// We don't render anything here — every PDP visit canonicalizes to a
// per-SKU URL so each variant has its own prerendered HTML. This route
// looks up the product's front variant and 307s to it.
export const Route = createFileRoute("/product/$slug/")({
  loader: async ({ params }) => {
    const product = await getProductData({ data: { slug: params.slug } });
    if (!product) throw notFound();
    throw redirect({
      to: "/product/$slug/$sku",
      params: {
        slug: params.slug,
        sku: variantSkuPath(product.frontVariant.sku),
      },
      replace: true,
    });
  },
});
