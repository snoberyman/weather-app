// Rain at three depths. Far and middle drops fall on the back canvas, behind
// the hero letters; the nearest drops fall on the front canvas and are the only
// ones that hit the letters, where they splash (a ring and two droplets) and now
// and then leave a bead of water that runs down the side of a stroke and drips
// off. Heavy rain adds longer, faster drops and, in strong wind, low spray
// streaks along the bottom of the screen.
//
// Everything here runs every frame for hundreds of particles, so the pools are
// allocated once and reused, and drawing batches every drop of one depth into a
// single path: three strokes for all the rain, however heavy.
import { createPaletteFade } from '../palettes';
import { driftDirection } from '../noise';
import type { Layer } from '../engine';
import type { TextMask } from '../textMask';
import { sweepHit } from './collide';

// Sideways drift in px/s per kph of wind, at depth 1. Farther drops drift less,
// so the slant itself reads as depth.
export const SLANT = 14;
const DEPTHS = [0.35, 0.6, 1] as const;
const NEAR = 2; // index of the depth drawn in front of the letters
const NEAR_DEPTH = 0.9; // drops at least this near collide with the letters
const BUCKET_ALPHA = [0.22, 0.36, 0.6];
const BUCKET_WIDTH = [1, 1.2, 1.5];
const DROPS_PER_BUDGET = 0.7; // at level 1; heavy rain (level 2) doubles it
const WRAP = 40; // px beyond the sides before a drop wraps round

const SPLASH_POOL = 96;
const SPLASH_LIFE = 0.28; // s
const SPLASH_GRAVITY = 600; // px/s², for the two droplets thrown up

const BEAD_CHANCE = 1 / 12; // share of letter hits that leave a bead
const BEAD_POOL = 10;
const EDGE_SCAN = 12; // mask cells searched either side of a hit for a stroke edge
const HUG_CELLS = 4; // how far a bead may shift sideways per step to stay on the edge
const DRIP_GRAVITY = 900;

const SPRAY_PER_BUDGET = 0.08;

export interface Drop {
  x: number; // head of the drop, viewport px
  y: number;
  depth: number; // 0..1, 1 nearest
  speed: number; // px/s downward
  len: number; // streak length, px
  floor: number; // y past which the drop has left the screen
  bucket: number; // index into DEPTHS
}

export const makeDrop = (p: Partial<Drop> = {}): Drop => ({
  x: 0,
  y: 0,
  depth: 1,
  speed: 900,
  len: 20,
  floor: Infinity,
  bucket: NEAR,
  ...p,
});

export type DropStep = 'falling' | 'splash' | 'gone';

// Moves one drop by dt. `windKph` is signed: positive blows to the right.
// A near drop that crosses a letter top stops on it (its y becomes the surface)
// and reports a splash.
export function stepDrop(d: Drop, dt: number, windKph: number, mask: TextMask | null): DropStep {
  const x0 = d.x;
  const y0 = d.y;
  d.x += windKph * SLANT * d.depth * dt;
  d.y += d.speed * dt;
  if (mask && d.depth >= NEAR_DEPTH) {
    const hit = sweepHit(mask, x0, y0, d.x, d.y);
    if (hit !== null) {
      d.x = x0 + ((d.x - x0) * (hit - y0)) / (d.y - y0);
      d.y = hit;
      return 'splash';
    }
  }
  return d.y - d.len > d.floor ? 'gone' : 'falling';
}

export interface Bead {
  active: boolean;
  x: number;
  y: number;
  inward: 1 | -1; // which side of the bead the letter is on
  speed: number; // px/s while sliding
  phase: number; // stick-slip cycle
  dripping: boolean;
  vy: number; // px/s once it has dripped off
  floor: number;
}

export const makeBead = (p: Partial<Bead> = {}): Bead => ({
  active: true,
  x: 0,
  y: 0,
  inward: 1,
  speed: 24,
  phase: 0,
  dripping: false,
  vy: 0,
  floor: Infinity,
  ...p,
});

export type BeadStep = 'running' | 'dripping' | 'gone';

// A bead clings to the outside of a stroke: the cell it sits in is empty and the
// cell on its `inward` side is solid. Each step it moves down, then shifts
// sideways to keep that true, which is all it takes to trace the outline of any
// glyph, curves included, using the same pixel mask the drops collide with. When
// no edge is within reach (the bottom of the stroke, or an overhang) it lets go
// and falls as a drip.
//
// Water on glass does not slide at a steady rate: it sticks until enough has
// gathered, then lurches. The speed follows a sine cycle with a slow floor to
// give that stop-start run without any per-bead state beyond a phase.
export function stepBead(b: Bead, dt: number, mask: TextMask | null): BeadStep {
  if (b.dripping || !mask) {
    b.dripping = true;
    b.vy += DRIP_GRAVITY * dt;
    b.y += b.vy * dt;
    return b.y > b.floor ? 'gone' : 'dripping';
  }

  b.phase += dt * 5;
  const v = b.speed * (0.25 + 0.75 * Math.max(0, Math.sin(b.phase)));
  const y = b.y + v * dt;
  const step = mask.scale * b.inward;
  let x = b.x;
  let onEdge = false;
  if (mask.isSolid(x, y)) {
    // The stroke widens below: step outward until clear of it.
    for (let k = 0; k < HUG_CELLS && !onEdge; k++) {
      x -= step;
      onEdge = !mask.isSolid(x, y);
    }
  } else {
    // The stroke narrows or curves away: step inward until touching it.
    for (let k = 0; k <= HUG_CELLS && !onEdge; k++) {
      if (mask.isSolid(x + step, y)) onEdge = true;
      else x += step;
    }
  }

  b.y = y;
  if (!onEdge) {
    b.dripping = true;
    b.vy = v;
    return 'dripping';
  }
  b.x = x;
  return 'running';
}

interface Splash {
  active: boolean;
  x: number;
  y: number;
  age: number;
  spread: number; // px/s sideways for the two droplets
  lift: number; // px/s upward for the two droplets
}

interface Streak {
  x: number;
  y: number;
  len: number;
  speed: number;
  age: number;
  life: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function createRainLayer(): Layer {
  const fade = createPaletteFade();
  let ink = '#ffffff';
  const drops: Drop[] = [];
  let active = 0;
  const splashes: Splash[] = Array.from({ length: SPLASH_POOL }, () => ({
    active: false,
    x: 0,
    y: 0,
    age: 0,
    spread: 0,
    lift: 0,
  }));
  let nextSplash = 0;
  const beads: Bead[] = Array.from({ length: BEAD_POOL }, () => makeBead({ active: false }));
  const streaks: Streak[] = [];
  let activeStreaks = 0;
  let mask: TextMask | null = null;
  let maskLeft = 0;
  let maskTop = 0;
  let heavy = 0; // 0..1, how far past moderate the rain is
  let wind = 0; // signed kph

  function spawnDrop(d: Drop, i: number, width: number, height: number, anywhere: boolean) {
    // Depth by index keeps the three depths in fixed proportion at any count.
    d.bucket = i % DEPTHS.length;
    d.depth = DEPTHS[d.bucket];
    d.speed = (520 + 760 * d.depth) * (0.9 + 0.2 * Math.random()) * (1 + 0.15 * heavy);
    d.len = (8 + 18 * d.depth) * (0.85 + 0.3 * Math.random()) * (1 + 0.6 * heavy);
    d.floor = height;
    d.x = Math.random() * width;
    d.y = anywhere ? Math.random() * (height + d.len) : -d.len - Math.random() * height * 0.1;
  }

  function spawnStreak(s: Streak, width: number, height: number) {
    s.x = Math.random() * width;
    s.y = height * (0.86 + 0.14 * Math.random());
    s.len = 18 + 28 * Math.random();
    s.speed = wind * SLANT * (1.1 + 0.4 * Math.random());
    s.age = 0;
    s.life = 0.5 + 0.6 * Math.random();
  }

  function addSplash(x: number, y: number) {
    const s = splashes[nextSplash];
    nextSplash = (nextSplash + 1) % SPLASH_POOL; // the oldest splash makes way
    s.active = true;
    s.x = x;
    s.y = y;
    s.age = 0;
    s.spread = 20 + 25 * Math.random();
    s.lift = 60 + 40 * Math.random();
  }

  // A bead starts at the nearer side of the stroke the drop landed on, just
  // below its top, and runs down from there.
  function startBead(x: number, y: number, height: number) {
    if (!mask || Math.random() >= BEAD_CHANCE) return;
    let b: Bead | null = null;
    for (const candidate of beads) if (!candidate.active) b = candidate;
    if (!b) return;
    const s = mask.scale;
    const probe = y + s * 1.5;
    for (let k = 1; k <= EDGE_SCAN; k++) {
      const side = !mask.isSolid(x - k * s, probe) ? -1 : !mask.isSolid(x + k * s, probe) ? 1 : 0;
      if (!side) continue;
      b.active = true;
      b.dripping = false;
      b.x = x + side * k * s;
      b.y = probe;
      b.inward = side === -1 ? 1 : -1;
      b.speed = 14 + 20 * Math.random();
      b.phase = Math.random() * Math.PI * 2;
      b.vy = 0;
      b.floor = height;
      return;
    }
  }

  return {
    update(dt, c) {
      ink = fade.update(dt, c.params.kind, c.params.isDay, c.reducedMotion).ink;
      const { width, height } = c;

      // Splashes and beads sit on the letters, which scroll with the page while
      // the canvas stays put; move them by however far the mask moved. New
      // letters (a rebuilt mask) make them meaningless, so they go.
      if (c.mask !== mask) {
        mask = c.mask;
        for (const s of splashes) s.active = false;
        for (const b of beads) b.active = false;
      } else if (mask && (mask.left !== maskLeft || mask.top !== maskTop)) {
        const dx = mask.left - maskLeft;
        const dy = mask.top - maskTop;
        for (const s of splashes) {
          s.x += dx;
          s.y += dy;
        }
        for (const b of beads) {
          b.x += dx;
          b.y += dy;
        }
      }
      if (mask) {
        maskLeft = mask.left;
        maskTop = mask.top;
      }

      heavy = clamp01(c.levels.rain - 1);
      wind = c.params.windKph * driftDirection(c.params.windDegree);

      // Drops for a rising level start above the screen so the rain rolls in;
      // only the very first fill (or a still frame) scatters them everywhere.
      const want = Math.round(c.budget * DROPS_PER_BUDGET * c.levels.rain);
      const scatter = active === 0 || c.reducedMotion;
      while (drops.length < want) drops.push(makeDrop());
      for (let i = active; i < want; i++) spawnDrop(drops[i], i, width, height, scatter);
      active = want;

      for (let i = 0; i < active; i++) {
        const d = drops[i];
        const r = stepDrop(d, dt, wind, mask);
        if (r === 'splash') {
          addSplash(d.x, d.y);
          startBead(d.x, d.y, height);
          spawnDrop(d, i, width, height, false);
        } else if (r === 'gone') {
          spawnDrop(d, i, width, height, false);
        } else if (d.x > width + WRAP) d.x -= width + 2 * WRAP;
        else if (d.x < -WRAP) d.x += width + 2 * WRAP;
      }

      for (const s of splashes) {
        if (!s.active) continue;
        s.age += dt;
        if (s.age >= SPLASH_LIFE) s.active = false;
      }
      for (const b of beads) if (b.active && stepBead(b, dt, mask) === 'gone') b.active = false;

      // Wind-blown spray only in heavy rain with wind over 20 kph, growing in
      // over the next 10 kph rather than switching on.
      const spray = heavy * clamp01((Math.abs(wind) - 20) / 10);
      const wantStreaks = Math.round(c.budget * SPRAY_PER_BUDGET * spray);
      while (streaks.length < wantStreaks) streaks.push({ x: 0, y: 0, len: 0, speed: 0, age: 0, life: 1 });
      for (let i = activeStreaks; i < wantStreaks; i++) {
        spawnStreak(streaks[i], width, height);
        streaks[i].age = Math.random() * streaks[i].life;
      }
      activeStreaks = wantStreaks;
      for (let i = 0; i < activeStreaks; i++) {
        const s = streaks[i];
        s.x += s.speed * dt;
        s.age += dt;
        if (s.age >= s.life) spawnStreak(s, width, height);
      }
    },

    draw(back, front, c) {
      const fadeIn = clamp01(c.levels.rain * 2);
      if (active > 0) {
        const paths = [new Path2D(), new Path2D(), new Path2D()];
        for (let i = 0; i < active; i++) {
          const d = drops[i];
          // The streak trails back along the drop's own velocity.
          const tail = (wind * SLANT * d.depth) / d.speed;
          const p = paths[d.bucket];
          p.moveTo(d.x, d.y);
          p.lineTo(d.x - tail * d.len, d.y - d.len);
        }
        for (let b = 0; b < paths.length; b++) {
          const ctx = b === NEAR ? front : back;
          ctx.strokeStyle = ink;
          ctx.globalAlpha = BUCKET_ALPHA[b] * fadeIn;
          ctx.lineWidth = BUCKET_WIDTH[b];
          ctx.stroke(paths[b]);
        }
      }

      // Splashes in two age groups, so a whole group shares one alpha and one
      // stroke while still visibly fading.
      const rings = [new Path2D(), new Path2D()];
      const droplets = [new Path2D(), new Path2D()];
      let anySplash = false;
      for (const s of splashes) {
        if (!s.active) continue;
        anySplash = true;
        const t = s.age / SPLASH_LIFE;
        const g = t < 0.5 ? 0 : 1;
        const rx = 1.5 + 7 * t;
        rings[g].moveTo(s.x + rx, s.y);
        rings[g].ellipse(s.x, s.y, rx, rx * 0.3, 0, 0, Math.PI * 2);
        const dy = -s.lift * s.age + 0.5 * SPLASH_GRAVITY * s.age * s.age;
        droplets[g].rect(s.x - s.spread * s.age - 0.8, s.y + dy - 0.8, 1.6, 1.6);
        droplets[g].rect(s.x + s.spread * s.age * 0.8 - 0.8, s.y + dy * 1.2 - 0.8, 1.6, 1.6);
      }
      if (anySplash) {
        front.strokeStyle = ink;
        front.fillStyle = ink;
        front.lineWidth = 1;
        for (let g = 0; g < 2; g++) {
          front.globalAlpha = (g === 0 ? 0.7 : 0.35) * fadeIn;
          front.stroke(rings[g]);
          front.fill(droplets[g]);
        }
      }

      const beadDots = new Path2D();
      const trails = new Path2D();
      let anyBead = false;
      for (const b of beads) {
        if (!b.active) continue;
        anyBead = true;
        beadDots.moveTo(b.x + 1.8, b.y);
        beadDots.arc(b.x, b.y, 1.8, 0, Math.PI * 2);
        if (!b.dripping) {
          trails.moveTo(b.x, b.y - 7);
          trails.lineTo(b.x, b.y);
        }
      }
      if (anyBead) {
        front.fillStyle = ink;
        front.strokeStyle = ink;
        front.lineWidth = 1.2;
        front.globalAlpha = 0.3 * fadeIn;
        front.stroke(trails);
        front.globalAlpha = 0.85 * fadeIn;
        front.fill(beadDots);
      }

      if (activeStreaks > 0) {
        const spray = new Path2D();
        const dir = Math.sign(wind);
        for (let i = 0; i < activeStreaks; i++) {
          const s = streaks[i];
          // Length swells and shrinks over the streak's life instead of an
          // alpha per streak, so all of them share one stroke.
          const len = s.len * Math.sin((Math.PI * s.age) / s.life);
          spray.moveTo(s.x, s.y);
          spray.lineTo(s.x - dir * len, s.y + len * 0.08);
        }
        front.strokeStyle = ink;
        front.lineWidth = 1;
        front.globalAlpha = 0.22;
        front.stroke(spray);
      }

      back.globalAlpha = 1;
      front.globalAlpha = 1;
    },
  };
}
