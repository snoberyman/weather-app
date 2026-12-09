// Collision between falling particles and the hero letters, shared by rain and
// snow. Particles test the text mask (a pixel grid of the rendered glyphs)
// rather than glyph outlines: a grid lookup is a single array read whatever the
// font, it includes accents and counters for free, and it can be written to,
// which is how settled snow becomes something later flakes land on.

import type { TextMask } from '../textMask';

// Top edge, in viewport px, of the mask cell containing y.
export function cellTop(mask: TextMask, y: number): number {
  return mask.top + Math.floor((y - mask.top) / mask.scale) * mask.scale;
}

// Where a particle moving from (x0, y0) to (x1, y1) this frame lands on a letter
// top: the y of the surface it hit, or null if it hit nothing.
//
// A raindrop covers 15–20 px per frame, more than a thin stroke is tall, so
// testing only the end point would let drops tunnel through. The path is walked
// one mask cell at a time instead. Only upward-facing surfaces count (the cell
// above the hit must be empty); a particle that swayed into the side of a stroke,
// or that starts inside a letter because the page scrolled under it, keeps
// falling and is drawn over the letter rather than sticking to a wall.
export function sweepHit(mask: TextMask, x0: number, y0: number, x1: number, y1: number): number | null {
  const { left, top, scale } = mask;
  // Cheap rejection: most particles are nowhere near the hero.
  if (Math.max(y0, y1) < top || Math.min(y0, y1) >= top + mask.height) return null;
  if (Math.max(x0, x1) < left || Math.min(x0, x1) >= left + mask.width) return null;
  if (mask.isSolid(x0, y0)) return null;

  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(y1 - y0), Math.abs(x1 - x0)) / scale));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    if (!mask.isSolid(x, y)) continue;
    const surface = cellTop(mask, y);
    return mask.isSolid(x, surface - scale / 2) ? null : surface;
  }
  return null;
}
