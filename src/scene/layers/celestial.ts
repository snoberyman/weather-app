// Sun by day, stars by night, on the back canvas behind the clouds. The sun is
// drawn as flat concentric discs (a printed sun, not a lens flare) and placed
// on an arc by the city's real time of day. Stars twinkle at their own rates
// so the field never pulses in unison; under reduced motion they hold still.
import { mix, rgba } from '../color';
import { createPaletteFade } from '../palettes';
import type { Layer } from '../engine';

// Where the sun sits when there is no real clock (a previewed scene): late
// afternoon, low on the right, clear of the left-aligned hero type.
const DEFAULT_PROGRESS = 0.8;

// Glow rings from outside in: radius as a multiple of the disc, and opacity.
const RINGS: [radius: number, alpha: number][] = [
  [3.2, 0.12],
  [2.3, 0.16],
  [1.55, 0.24],
  [1, 1],
];

interface Star {
  x: number; // 0..1 of the viewport
  y: number;
  size: number;
  base: number; // resting brightness
  rate: number; // twinkle speed, rad/s
  phase: number;
}

// Small seeded generator (mulberry32): the star field is the same on every
// visit and after every resize, rather than reshuffling.
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeStars(count: number): Star[] {
  const r = rng(1729);
  return Array.from({ length: count }, () => {
    const big = r() < 0.08;
    return {
      x: r(),
      y: r() ** 1.4 * 0.8, // thicker toward the top, thinning to the horizon
      size: big ? 2.2 : 1 + r() * 0.6,
      base: big ? 0.95 : 0.35 + r() * 0.45,
      rate: 0.6 + r() * 2,
      phase: r() * Math.PI * 2,
    };
  });
}

export function createCelestialLayer(): Layer {
  const fade = createPaletteFade();
  let palette = fade.update(0, 'clear', true, true);
  let stars: Star[] = [];

  return {
    update(dt, c) {
      palette = fade.update(dt, c.params.kind, c.params.isDay, c.reducedMotion);
      // A quarter of the particle budget keeps the count proportional to the
      // viewport area and lets slower devices draw fewer.
      const count = Math.round(c.budget / 4);
      if (count !== stars.length) stars = makeStars(count);
    },
    draw(back, _front, c) {
      const { width: w, height: h, levels } = c;

      if (levels.sun > 0.001) {
        const p = c.params.sunProgress ?? DEFAULT_PROGRESS;
        const x = w * (0.12 + 0.76 * p);
        const y = h * (0.6 - 0.48 * Math.sin(Math.PI * p));
        const radius = Math.min(w, h) * 0.075;
        const disc = mix(palette.skyBottom, '#ffffff', 0.72);
        for (const [k, a] of RINGS) {
          back.fillStyle = rgba(disc, a * levels.sun);
          back.beginPath();
          back.arc(x, y, radius * k, 0, Math.PI * 2);
          back.fill();
        }
      }

      if (levels.stars > 0.001) {
        back.fillStyle = palette.ink;
        for (const s of stars) {
          const twinkle = c.reducedMotion ? 1 : 0.55 + 0.45 * Math.sin(c.time * s.rate + s.phase);
          back.globalAlpha = levels.stars * s.base * twinkle;
          back.fillRect(s.x * w, s.y * h, s.size, s.size);
        }
        back.globalAlpha = 1;
      }
    },
  };
}
