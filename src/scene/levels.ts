// Turns a scene description into target effect levels and eases the live levels
// toward them. Layers read only levels, never the condition kind, so a change of
// weather becomes a smooth blend: rain fades out while clouds thin, and so on.
import type { Intensity, Levels, SceneKind, SceneParams } from './types';

export const ZERO_LEVELS: Levels = Object.freeze({
  clouds: 0,
  fog: 0,
  rain: 0,
  snow: 0,
  storm: 0,
  stars: 0,
  sun: 0,
});

const PRECIP_AMOUNT: Record<Intensity, number> = { light: 0.5, moderate: 1, heavy: 2 };

const CLOUD_COVER: Record<SceneKind, number> = {
  clear: 0,
  partlyCloudy: 0.45,
  cloudy: 1,
  fog: 0.6,
  rain: 0.85,
  snow: 0.85,
  storm: 1,
};

// Share of the sky that stays open, which is how much sun or stars show through.
const OPEN_SKY: Partial<Record<SceneKind, number>> = { clear: 1, partlyCloudy: 0.6 };

export function targetLevels(p: SceneParams): Levels {
  const amount = PRECIP_AMOUNT[p.intensity];
  const open = OPEN_SKY[p.kind] ?? 0;
  const levels: Levels = {
    ...ZERO_LEVELS,
    clouds: p.intensity === 'heavy' ? 1 : CLOUD_COVER[p.kind],
    fog: p.kind === 'fog' ? 1 : 0,
    storm: p.kind === 'storm' ? 1 : 0,
    sun: p.isDay ? open : 0,
    stars: p.isDay ? 0 : open,
  };
  switch (p.precip) {
    case 'rain':
      levels.rain = amount;
      break;
    case 'snow':
    case 'pellets':
      levels.snow = amount;
      break;
    case 'mixed':
      // Sleet reads as rain with a few flakes in it.
      levels.rain = amount;
      levels.snow = amount * 0.15;
      break;
  }
  return levels;
}

// Below this gap a level snaps to its target, so easing actually finishes.
const SNAP = 1e-3;

// Exponential approach: each level closes the same fraction of its remaining gap
// per second, independent of frame rate, and can never pass the target.
export function easeLevels(cur: Levels, target: Levels, dt: number, rate = 0.9): Levels {
  const k = 1 - Math.exp(-rate * Math.max(0, dt));
  const next = { ...cur };
  for (const key of Object.keys(target) as (keyof Levels)[]) {
    const gap = target[key] - cur[key];
    next[key] = Math.abs(gap) * (1 - k) < SNAP ? target[key] : cur[key] + gap * k;
  }
  return next;
}
