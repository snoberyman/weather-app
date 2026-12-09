// Ground fog on the front canvas, so it drifts across the lower part of the
// hero letters. Two noise layers cover the bottom 60% of the viewport, fading
// to nothing at the top of that band, and slide past each other at different
// speeds so the mist looks alive.
import { FOG_MAX_ALPHA, createPaletteFade } from '../palettes';
import {
  createTintedPattern,
  fillTiled,
  driftDirection,
  driftSpeed,
  posterise,
  rasteriseNoise,
  type NoiseSpec,
} from '../noise';
import type { Layer } from '../engine';

const BAND = 0.6; // share of the viewport, from the bottom, that fog may cover

// Two layers at opacity o stack to 1 - (1 - o)², so each gets the o that makes
// the stack exactly FOG_MAX_ALPHA where both are solid. That bound is what the
// palette tests check the hero's contrast against, so fog can never make the
// letters unreadable however the layers line up.
const LAYER_ALPHA = 1 - Math.sqrt(1 - FOG_MAX_ALPHA);

// Denser toward the ground (y = 1), posterised into three flat steps.
const fogShape = (n: number, y: number) =>
  posterise(y * 1.25 * (0.6 + (n - 0.5) * 2.4), [
    [0.28, 0.4],
    [0.5, 0.7],
    [0.75, 1],
  ]);

const spec = (seed: number, freqX: number): NoiseSpec => ({
  width: 1800,
  height: 360,
  freqX,
  freqY: freqX * 5, // long horizontal streaks, as fog lies in layers
  octaves: 3,
  seed,
  shape: fogShape,
});

const LAYERS = [
  { depth: 0.3, spec: spec(5, 0.0012) },
  { depth: 0.55, spec: spec(13, 0.0019) },
];

export function createFogLayer(): Layer {
  const fade = createPaletteFade();
  const tiles: (CanvasImageSource | null)[] = LAYERS.map(() => null);
  const tints = LAYERS.map(() => createTintedPattern());
  const offsets = [0, 700];
  let colour = '';
  let disposed = false;

  const ready = Promise.all(
    LAYERS.map((l, i) =>
      rasteriseNoise(l.spec).then((tile) => {
        if (!disposed) tiles[i] = tile;
        else if (tile instanceof ImageBitmap) tile.close();
      }),
    ),
  ).then(() => {});

  return {
    ready,
    update(dt, c) {
      colour = fade.update(dt, c.params.kind, c.params.isDay, c.reducedMotion).mist;
      if (c.reducedMotion) return;
      const v = driftSpeed(c.params.windKph) * driftDirection(c.params.windDegree);
      LAYERS.forEach((l, i) => (offsets[i] = (offsets[i] + v * l.depth * dt) % l.spec.width));
    },
    draw(_back, front, c) {
      const amount = Math.min(1, c.levels.fog);
      if (amount <= 0.001) return;
      const h = BAND * c.height;
      LAYERS.forEach((l, i) => {
        const tile = tiles[i];
        if (!tile) return;
        const pattern = tints[i](front, tile, l.spec.width, l.spec.height, colour);
        if (!pattern) return;
        front.globalAlpha = amount * LAYER_ALPHA;
        fillTiled(front, pattern, offsets[i], c.height - h, l.spec.height, h, c.width);
      });
      front.globalAlpha = 1;
    },
    clear() {
      disposed = true;
      for (const t of tiles) if (t instanceof ImageBitmap) t.close();
    },
  };
}
