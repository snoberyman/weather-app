// The one surface colour the interface puts text on: the search box and its
// error, the preview menu and the details section. It is the sky's top colour
// with a little ink mixed in, so it belongs to the scene yet stays solid, and
// its contrast is a fixed property of each palette that a test can check
// (src/lib/surface.test.ts) rather than whatever the canvas happens to show.
//
// CSS builds the same colour as --surface in src/index.css with
// `color-mix(in srgb, var(--sky-top) 92%, var(--ink))`; this module is the
// tested definition, and the charts use it directly.
import { mix } from '../scene/color'
import type { Palette } from '../scene/palettes'

export const SURFACE_INK_SHARE = 0.08

export function surfaceFor(p: Palette): string {
  return mix(p.skyTop, p.ink, SURFACE_INK_SHARE)
}
