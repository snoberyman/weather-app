// Lightning for storms: a branching bolt on the back canvas, in the sky behind
// the letters, plus a callback that lets the engine flash the whole page and
// edge-light the hero type. Strikes come 4–10 s apart and never closer than
// MIN_STRIKE_GAP, which also caps flashing for photosensitive visitors; under
// reduced motion there are none at all.
import type { Layer } from '../engine';

export const MIN_STRIKE_GAP = 4; // s between flash sequences, at least
const FIRST_STRIKE = 1.5; // s into a storm before the first strike
const BOLT_FADE = 0.3; // s for a bolt to fade after a (re)strike
const RESTRIKE_CHANCE = 0.45;
const MIN_SEGMENT = 14; // px; subdivision stops below this
const ROUGHNESS = 0.25; // first displacement as a share of the bolt's length

// Seconds until the next strike: 4 to just under 10.
export function nextStrikeDelay(rand: () => number = Math.random): number {
  return MIN_STRIKE_GAP + rand() * 6;
}

// Polylines as flat [x0, y0, x1, y1, …] arrays.
export interface Bolt {
  trunk: number[];
  branches: number[][];
}

// Midpoint displacement: split the segment at its midpoint, push the midpoint
// sideways by a random amount, and repeat on both halves with half the
// displacement. Large kinks at the top level and ever finer jitter below give
// the self-similar zigzag of a real discharge, from a few lines of recursion.
function displace(out: number[], ax: number, ay: number, bx: number, by: number, spread: number, rand: () => number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < MIN_SEGMENT) {
    out.push(bx, by);
    return;
  }
  const off = (rand() - 0.5) * spread;
  // Offset along the segment's normal, so the kink is sideways to its direction.
  const mx = (ax + bx) / 2 - (dy / len) * off;
  const my = (ay + by) / 2 + (dx / len) * off;
  displace(out, ax, ay, mx, my, spread / 2, rand);
  displace(out, mx, my, bx, by, spread / 2, rand);
}

function jagged(ax: number, ay: number, bx: number, by: number, rand: () => number): number[] {
  const out = [ax, ay];
  displace(out, ax, ay, bx, by, Math.hypot(bx - ax, by - ay) * ROUGHNESS, rand);
  return out;
}

// A trunk from (x0, y0) to (x1, y1) with two to four branches. Each branch
// leaves from a vertex in the upper part of the trunk, angled off its direction,
// and is itself a smaller displaced line, so branches look like the trunk.
export function createBolt(x0: number, y0: number, x1: number, y1: number, rand: () => number = Math.random): Bolt {
  const trunk = jagged(x0, y0, x1, y1, rand);
  const vertices = trunk.length / 2;
  const heading = Math.atan2(y1 - y0, x1 - x0);
  const branches: number[][] = [];
  const count = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < count; i++) {
    const v = 1 + Math.floor(rand() * vertices * 0.7);
    const sx = trunk[v * 2];
    const sy = trunk[v * 2 + 1];
    const side = rand() < 0.5 ? -1 : 1;
    const angle = heading + side * (0.35 + 0.45 * rand());
    const length = Math.max(MIN_SEGMENT * 2, (y1 - sy) * (0.25 + 0.25 * rand()));
    branches.push(jagged(sx, sy, sx + Math.cos(angle) * length, sy + Math.sin(angle) * length, rand));
  }
  return { trunk, branches };
}

function polylinePath(points: number[]): Path2D {
  const p = new Path2D();
  p.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) p.lineTo(points[i], points[i + 1]);
  return p;
}

export function createLightningLayer(onStrike: () => void, rand: () => number = Math.random): Layer {
  let wait = FIRST_STRIKE;
  let sinceLast = Infinity;
  let bolt: Bolt | null = null;
  // Built on first draw rather than at the strike: update stays free of
  // canvas APIs, and the path is made once per bolt, not once per frame.
  let paths: { trunk: Path2D; branches: Path2D } | null = null;
  let pulseAge = Infinity; // s since the bolt last lit up
  let restrikeIn = -1; // s until a pending re-strike, or -1

  function strike(width: number, height: number) {
    const x0 = width * (0.1 + 0.8 * rand());
    const x1 = x0 + (rand() - 0.5) * width * 0.3;
    bolt = createBolt(x0, -10, x1, height * (0.45 + 0.3 * rand()), rand);
    paths = null;
    pulseAge = 0;
    sinceLast = 0;
    wait = nextStrikeDelay(rand);
    // Real strikes often flicker: the same channel carries a second discharge
    // a fraction of a second later. It belongs to the same flash sequence.
    restrikeIn = rand() < RESTRIKE_CHANCE ? 0.12 + 0.1 * rand() : -1;
    onStrike();
  }

  return {
    update(dt, c) {
      sinceLast += dt;
      pulseAge += dt;
      const stormy = c.params.kind === 'storm' && c.levels.storm > 0.5 && !c.reducedMotion;
      if (!stormy) {
        restrikeIn = -1;
        pulseAge = Infinity;
        return;
      }
      if (restrikeIn >= 0) {
        restrikeIn -= dt;
        if (restrikeIn < 0) {
          pulseAge = 0;
          onStrike();
        }
      }
      wait -= dt;
      if (wait <= 0 && sinceLast >= MIN_STRIKE_GAP) strike(c.width, c.height);
    },

    draw(back) {
      const alpha = 1 - pulseAge / BOLT_FADE;
      if (!bolt || alpha <= 0) return;
      if (!paths) {
        const branches = new Path2D();
        for (const b of bolt.branches) branches.addPath(polylinePath(b));
        paths = { trunk: polylinePath(bolt.trunk), branches };
      }
      back.lineCap = 'round';
      back.lineJoin = 'round';
      // A wide faint stroke under a thin bright one reads as glow without
      // the cost of a blur or a gradient.
      for (const [path, width, share] of [
        [paths.trunk, 2.2, 1],
        [paths.branches, 1.1, 0.7],
      ] as const) {
        back.strokeStyle = '#d9ccff';
        back.lineWidth = width * 4;
        back.globalAlpha = alpha * share * 0.25;
        back.stroke(path);
        back.strokeStyle = '#ffffff';
        back.lineWidth = width;
        back.globalAlpha = alpha * share;
        back.stroke(path);
      }
      back.globalAlpha = 1;
    },
  };
}
