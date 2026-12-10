// Snow, and its small fast cousin, ice pellets. Each flake sways on its own sine
// wave and drifts with the wind. Flakes nearer than NEAR_FLAKE fall in front of
// the letters and settle on them; the rest fall behind.
//
// Settling has two halves. The flake is painted into a persistent pile bitmap
// (the front canvas is cleared every frame, so anything that should stay has to
// live somewhere else) and marked solid in the text mask, so the next flake
// lands on top of it rather than on the bare letter: piles grow upward along
// the real outline of each glyph. Left alone they would eventually bury the
// type, so once MELT_THRESHOLD flakes have settled the pile fades out over
// MELT_SECONDS and the mask is reset to the letters alone, and the cycle starts
// again. Snow stopping (or a city change clearing the weather) melts it too,
// and the pile also fades with the snow level, so a fast clear takes it along.
//
// The pile bitmap and the mask are both anchored to the hero's grid, not the
// viewport, so a pile stays on its letters while the page scrolls.
//
// The engine rebuilds the mask whenever the hero's layout changes, and a fresh
// mask knows only the letters. Snow on letters that kept their place (the city
// when only the temperature changed, say) is carried over and marked into the
// new mask; snow on letters that moved or went away fades out over
// PILE_FADE_SECONDS where it was, rather than vanishing from one frame to the
// next.
import { contrastRatio } from '../color';
import { createPaletteFade } from '../palettes';
import { driftDirection } from '../noise';
import type { Layer } from '../engine';
import type { Glyph, TextMask } from '../textMask';
import { sweepHit } from './collide';

export const MELT_THRESHOLD = 160; // settled flakes before the pile melts
export const MELT_SECONDS = 2;
export const NEAR_FLAKE = 0.55; // flakes nearer than this settle on the letters
export const PILE_FADE_SECONDS = 0.5; // snow left behind by a letter that moved
const MID_FLAKE = 0.38;
const SNOW_SLANT = 5; // px/s of drift per kph of wind at depth 1; flakes are light but slow
const FLAKES_PER_BUDGET = 0.5; // at level 1; heavy snow (level 2) doubles it
const SNOW_GONE = 0.05; // below this level the snow has stopped and the pile melts
const PELLET_BOUNCE = 0.3; // share of fall speed a pellet keeps, upward, after a bounce
const RECOVER = 5; // 1/s, how fast a bounced pellet returns to its fall speed
const WRAP = 30;
const BUCKET_ALPHA = [0.5, 0.75, 0.95];
const FLAKE = '#ffffff';
const TAU = Math.PI * 2;
const SAME_PLACE = 1; // px a letter's box may shift and still count as unmoved

export interface Flake {
  x: number;
  y: number;
  vy: number; // current px/s downward
  fall: number; // the speed it settles back to
  depth: number; // 0..1, 1 nearest
  r: number;
  sway: number; // px either side of its path
  swayRate: number; // rad/s
  phase: number;
  floor: number; // y past which it has left the screen
  pellet: boolean;
  bounced: boolean;
}

export const makeFlake = (p: Partial<Flake> = {}): Flake => ({
  x: 0,
  y: 0,
  vy: 60,
  fall: 60,
  depth: 1,
  r: 2,
  sway: 0,
  swayRate: 1,
  phase: 0,
  floor: Infinity,
  pellet: false,
  bounced: false,
  ...p,
});

export type FlakeStep = 'falling' | 'settled' | 'gone';

// Moves one flake by dt. `windKph` is signed: positive blows to the right. A
// near flake that lands on a letter top (or on snow already there) stops just
// above the surface and reports 'settled'; a pellet bounces once instead and
// is gone if it lands again.
export function stepFlake(f: Flake, dt: number, windKph: number, mask: TextMask | null): FlakeStep {
  const x0 = f.x;
  const y0 = f.y;
  f.phase += f.swayRate * dt;
  f.vy += (f.fall - f.vy) * Math.min(1, dt * RECOVER);
  // The derivative of sway·sin(phase), so the flake's position swings ±sway.
  f.x += (windKph * SNOW_SLANT * f.depth + f.sway * f.swayRate * Math.cos(f.phase)) * dt;
  f.y += f.vy * dt;

  if (mask && f.depth > NEAR_FLAKE && f.vy > 0) {
    const hit = sweepHit(mask, x0, y0, f.x, f.y);
    if (hit !== null) {
      f.x = x0 + ((f.x - x0) * (hit - y0)) / (f.y - y0);
      f.y = hit - 1;
      if (!f.pellet) return 'settled';
      if (f.bounced) return 'gone';
      f.bounced = true;
      f.vy = -f.fall * PELLET_BOUNCE;
      return 'falling';
    }
  }
  return f.y - f.r > f.floor ? 'gone' : 'falling';
}

export interface SnowLayer extends Layer {
  readonly settled: number; // flakes in the current pile
  readonly melting: boolean;
  // Opacity, 1 down to 0, of snow fading off letters a rebuilt mask moved or
  // dropped; 0 when nothing is fading.
  readonly fading: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

const sameGlyph = (a: Glyph, b: Glyph) =>
  a.text === b.text &&
  Math.abs(a.x - b.x) <= SAME_PLACE &&
  Math.abs(a.y - b.y) <= SAME_PLACE &&
  Math.abs(a.width - b.width) <= SAME_PLACE &&
  Math.abs(a.height - b.height) <= SAME_PLACE;

// The letter a settled flake rests on, in document coordinates: of the letters
// under it, the one whose top is closest below. Snow piles upward from a
// letter's top, and can also lie inside it (on the bar of an A), but never
// below it. Null if the flake is over no letter.
export function glyphUnder(glyphs: Glyph[], x: number, y: number, r: number): Glyph | null {
  let best: Glyph | null = null;
  let bestGap = Infinity;
  for (const g of glyphs) {
    if (x < g.x - r || x > g.x + g.width + r || y > g.y + g.height) continue;
    const gap = Math.max(0, g.y - y);
    if (gap < bestGap) {
      best = g;
      bestGap = gap;
    }
  }
  return best;
}

// Snow left on letters that moved, painted into its own bitmap and faded out.
interface Fade {
  flakes: number[]; // x, y, r triples in document coordinates
  originX: number; // document position of the bitmap's top-left corner
  originY: number;
  width: number; // CSS px
  height: number;
  // Window scroll when the fade began, for placing it once no mask is left
  // to report the current one.
  scrollX: number;
  scrollY: number;
  bitmap: HTMLCanvasElement | null; // painted on first draw
  elapsed: number;
}

const fadeAlpha = (f: Fade) => clamp01(1 - f.elapsed / PILE_FADE_SECONDS);

// How opaque the settled pile is drawn. It fades with the snow level the same
// way the falling flakes do, so when a city change clears the weather in half
// a second the pile melts off the letters with the snow instead of hanging on
// for the two-second melt and vanishing when the letters change. During a
// melt (`meltProgress` 0..1) whichever fade is further along wins.
export function pileAlpha(snowLevel: number, meltProgress: number): number {
  return Math.min(clamp01(snowLevel * 2), clamp01(1 - meltProgress));
}

export function createSnowLayer(): SnowLayer {
  const fade = createPaletteFade();
  let shade = '#000000';
  const flakes: Flake[] = [];
  let active = 0;
  let mask: TextMask | null = null;

  let settled = 0;
  let melting = false;
  let meltElapsed = 0;
  // Every flake in the pile, as x, y, r triples in document coordinates, so
  // the pile can be carried over to a rebuilt mask. The first `painted`
  // triples are already in the pile bitmap; the rest wait for the next draw.
  let pileFlakes: number[] = [];
  let painted = 0;
  let pile: HTMLCanvasElement | null = null;
  let pileCtx: CanvasRenderingContext2D | null = null;
  let fades: Fade[] = [];

  function clearPileBitmap() {
    painted = 0;
    if (pile && pileCtx) {
      pileCtx.save();
      pileCtx.setTransform(1, 0, 0, 1, 0, 0);
      pileCtx.clearRect(0, 0, pile.width, pile.height);
      pileCtx.restore();
    }
  }

  function resetPile() {
    settled = 0;
    melting = false;
    meltElapsed = 0;
    pileFlakes = [];
    clearPileBitmap();
  }

  // Splits the pile between the letters the new mask kept in place and those
  // it did not. Kept snow is marked into the new mask (it starts with the
  // letters alone) and repainted against its corner; the rest starts fading.
  function changeMask(next: TextMask | null) {
    const prev = mask;
    mask = next;
    if (!prev || !pileFlakes.length) {
      resetPile();
      return;
    }
    const kept: number[] = [];
    const dropped: number[] = [];
    for (let i = 0; i < pileFlakes.length; i += 3) {
      const [x, y, r] = [pileFlakes[i], pileFlakes[i + 1], pileFlakes[i + 2]];
      const under = glyphUnder(prev.glyphs, x, y, r);
      const stays = next && under && next.glyphs.some((g) => sameGlyph(g, under));
      (stays ? kept : dropped).push(x, y, r);
    }
    if (dropped.length) {
      fades.push({
        flakes: dropped,
        originX: prev.originX,
        originY: prev.originY,
        width: prev.width,
        height: prev.height,
        scrollX: prev.originX - prev.left,
        scrollY: prev.originY - prev.top,
        bitmap: null,
        elapsed: 0,
      });
    }
    pileFlakes = kept;
    clearPileBitmap();
    if (next) {
      for (let i = 0; i < kept.length; i += 3) {
        next.markSolid(kept[i] - next.originX + next.left, kept[i + 1] - next.originY + next.top, kept[i + 2]);
      }
    }
    // A melt under way carries on with what is left. The settle count only
    // decides when the next melt starts, so it follows the pile.
    settled = kept.length / 3;
    if (!settled) {
      melting = false;
      meltElapsed = 0;
    }
  }

  function spawn(f: Flake, width: number, height: number, heavy: number, pellet: boolean, anywhere: boolean) {
    f.depth = 0.2 + 0.8 * Math.random();
    f.pellet = pellet;
    f.bounced = false;
    if (pellet) {
      f.r = 0.7 + 1.1 * f.depth;
      f.fall = 240 + 320 * f.depth;
      f.sway = 0;
    } else {
      f.r = 0.8 + 2.2 * f.depth;
      f.fall = (22 + 50 * f.depth) * (1 + 0.25 * heavy);
      f.sway = 4 + 14 * Math.random();
    }
    f.vy = f.fall;
    f.swayRate = 0.6 + Math.random();
    f.phase = Math.random() * TAU;
    f.floor = height;
    f.x = Math.random() * width;
    f.y = anywhere ? Math.random() * height : -f.r - Math.random() * height * 0.1;
  }

  // The pile bitmap matches the mask's area at the canvas's pixel density, so
  // it can be drawn at the mask's current position in one drawImage.
  function ensurePile(front: CanvasRenderingContext2D, m: TextMask) {
    const dpr = front.getTransform().a || 1;
    const w = Math.ceil(m.width * dpr);
    const h = Math.ceil(m.height * dpr);
    if (!pile || pile.width !== w || pile.height !== h) {
      pile = document.createElement('canvas');
      pile.width = w;
      pile.height = h;
      pileCtx = pile.getContext('2d');
    }
    pileCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    return pileCtx;
  }

  // Paints flakes[from..] (document coordinates) into a bitmap whose corner
  // sits at originX, originY.
  function paintFlakes(
    ctx: CanvasRenderingContext2D,
    flakes: number[],
    from: number,
    originX: number,
    originY: number,
  ) {
    const path = new Path2D();
    for (let i = from; i < flakes.length; i += 3) {
      const x = flakes[i] - originX;
      const y = flakes[i + 1] - originY;
      const r = flakes[i + 2];
      path.moveTo(x + r, y);
      path.arc(x, y, r, 0, TAU);
    }
    fillFlakes(ctx, path, 1);
  }

  function paintPending(front: CanvasRenderingContext2D, m: TextMask) {
    const ctx = ensurePile(front, m);
    if (!ctx) return;
    paintFlakes(ctx, pileFlakes, painted, m.originX, m.originY);
    painted = pileFlakes.length;
  }

  function drawFade(front: CanvasRenderingContext2D, f: Fade, alpha: number) {
    if (!f.bitmap) {
      const dpr = front.getTransform().a || 1;
      f.bitmap = document.createElement('canvas');
      f.bitmap.width = Math.ceil(f.width * dpr);
      f.bitmap.height = Math.ceil(f.height * dpr);
      const ctx = f.bitmap.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintFlakes(ctx, f.flakes, 0, f.originX, f.originY);
    }
    // Follows the page while it fades, like the pile it came from.
    const scrollX = mask ? mask.originX - mask.left : f.scrollX;
    const scrollY = mask ? mask.originY - mask.top : f.scrollY;
    front.globalAlpha = alpha;
    front.drawImage(f.bitmap, f.originX - scrollX, f.originY - scrollY, f.width, f.height);
    front.globalAlpha = 1;
  }

  // A faint offset shade under each flake keeps white snow visible on a pale
  // sky and separates a pile from light-coloured letters at night.
  function fillFlakes(ctx: CanvasRenderingContext2D, path: Path2D, alpha: number) {
    ctx.fillStyle = shade;
    ctx.globalAlpha = alpha * 0.3;
    ctx.translate(0.6, 0.9);
    ctx.fill(path);
    ctx.translate(-0.6, -0.9);
    ctx.fillStyle = FLAKE;
    ctx.globalAlpha = alpha;
    ctx.fill(path);
    ctx.globalAlpha = 1;
  }

  return {
    get settled() {
      return settled;
    },
    get melting() {
      return melting;
    },
    get fading() {
      return fades.reduce((most, f) => Math.max(most, fadeAlpha(f)), 0);
    },

    update(dt, c) {
      const palette = fade.update(dt, c.params.kind, c.params.isDay, c.reducedMotion);
      // Whichever of the ink and the sky is darker: the shade must contrast
      // with white snow whatever the scene.
      shade =
        contrastRatio(palette.ink, FLAKE) > contrastRatio(palette.skyTop, FLAKE) ? palette.ink : palette.skyTop;
      const { width, height } = c;

      // A new mask means the hero's layout changed: another city, the other
      // temperature unit, a resize that moved letters, the web font arriving.
      if (c.mask !== mask) changeMask(c.mask);
      for (const f of fades) f.elapsed += dt;
      fades = fades.filter((f) => f.elapsed < PILE_FADE_SECONDS);

      const heavy = clamp01(c.levels.snow - 1);
      const pellet = c.params.precip === 'pellets';
      const want = Math.round(c.budget * FLAKES_PER_BUDGET * c.levels.snow);
      const scatter = active === 0 || c.reducedMotion;
      while (flakes.length < want) flakes.push(makeFlake());
      for (let i = active; i < want; i++) spawn(flakes[i], width, height, heavy, pellet, scatter);
      active = want;

      if (!melting && settled > 0 && (settled >= MELT_THRESHOLD || c.levels.snow < SNOW_GONE)) {
        melting = true;
        meltElapsed = 0;
      }

      const wind = c.params.windKph * driftDirection(c.params.windDegree);
      for (let i = 0; i < active; i++) {
        const f = flakes[i];
        const r = stepFlake(f, dt, wind, mask);
        if (r === 'settled') {
          // While the pile melts, landing flakes melt into it rather than add to it.
          if (!melting && mask) {
            mask.markSolid(f.x, f.y, f.r);
            pileFlakes.push(f.x - mask.left + mask.originX, f.y - mask.top + mask.originY, f.r);
            settled++;
          }
          spawn(f, width, height, heavy, pellet, false);
        } else if (r === 'gone') {
          spawn(f, width, height, heavy, pellet, false);
        } else if (f.x > width + WRAP) f.x -= width + 2 * WRAP;
        else if (f.x < -WRAP) f.x += width + 2 * WRAP;
      }

      if (melting) {
        meltElapsed += dt;
        if (meltElapsed >= MELT_SECONDS) {
          mask?.reset();
          resetPile();
        }
      }
    },

    draw(back, front, c) {
      if (active > 0) {
        const paths = [new Path2D(), new Path2D(), new Path2D()];
        for (let i = 0; i < active; i++) {
          const f = flakes[i];
          if (f.depth <= MID_FLAKE) {
            // Far flakes are about a pixel across; a square is indistinguishable and cheaper.
            paths[0].rect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
          } else {
            const p = paths[f.depth > NEAR_FLAKE ? 2 : 1];
            p.moveTo(f.x + f.r, f.y);
            p.arc(f.x, f.y, f.r, 0, TAU);
          }
        }
        const fadeIn = clamp01(c.levels.snow * 2);
        fillFlakes(back, paths[0], BUCKET_ALPHA[0] * fadeIn);
        fillFlakes(back, paths[1], BUCKET_ALPHA[1] * fadeIn);
        fillFlakes(front, paths[2], BUCKET_ALPHA[2] * fadeIn);
      }

      // Fading snow follows the snow level as the pile does, so a clear
      // takes it along too.
      for (const f of fades) drawFade(front, f, fadeAlpha(f) * pileAlpha(c.levels.snow, 0));

      if (!mask) return;
      if (painted < pileFlakes.length) paintPending(front, mask);
      if (pile && painted > 0) {
        front.globalAlpha = pileAlpha(c.levels.snow, melting ? meltElapsed / MELT_SECONDS : 0);
        front.drawImage(pile, mask.left, mask.top, mask.width, mask.height);
        front.globalAlpha = 1;
      }
    },

    clear() {
      pile = null;
      pileCtx = null;
      fades = [];
    },
  };
}
