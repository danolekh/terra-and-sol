/**
 * Single source of truth for the responsive-image size ladder.
 *
 * Adding a new width here is the whole config change — run
 * `pnpm upload:backfill` afterwards and every existing media_asset will
 * grow that variant.
 *
 * The width is in CSS pixels of the resized output. We never upscale, so for
 * an original narrower than a rung the rung is silently skipped.
 */

import type { AssetVariant } from "#/db/schema";

export const SIZE_LADDER = [240, 480, 720, 1080, 1440, 1920] as const;
export const VARIANT_FORMAT: AssetVariant["format"] = "webp";
export const VARIANT_QUALITY = 82;

export type LadderWidth = (typeof SIZE_LADDER)[number];

/**
 * Resolve the *desired* ladder for a given original width. Caps at
 * originalWidth and appends the capped width as the top rung when the
 * original is smaller than the largest configured rung, so tiny uploads
 * still get one webp variant.
 */
export function ladderFor(originalWidth: number): number[] {
  const widths: number[] = SIZE_LADDER.filter((w) => w < originalWidth);
  const cap = Math.min(
    originalWidth,
    SIZE_LADDER[SIZE_LADDER.length - 1],
  );
  if (widths[widths.length - 1] !== cap) widths.push(cap);
  return widths;
}
