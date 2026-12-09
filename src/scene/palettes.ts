// Colour for every scene, day and night. Each sky is a flat, stylised field
// (drawn as a few hard-edged bands, like a screen print), not a photographic
// gradient, and each scene has its own hue so the weather reads from colour
// alone: marigold sun, aqua broken cloud, lilac overcast, sage fog, petrol rain,
// ice snow, bruised violet storm; at night, ultramarine, navy, graphite plum,
// dark sage, deep petrol, slate and aubergine.
//
// `ink` is the hero type colour and `inkSoft` the supporting text. The palette
// tests hold every pairing to WCAG: ink and inkSoft at 4.5:1 on the sky,
// inkSoft at 4.5:1 and ink at 3:1 over solid cloud, and the same floors when
// fog covers both the text and what is behind it. src/lib/surface.test.ts
// also holds ink and inkSoft to 4.5:1 on the interface surface made from
// each sky.
import { mix } from './color';
import type { SceneKind } from './types';

export interface Palette {
  skyTop: string;
  skyBottom: string;
  ink: string;
  inkSoft: string;
  mist: string;
  cloud: string;
}

// The most opaque the fog layers may get, combined, over open sky.
export const FOG_MAX_ALPHA = 0.55;

// Fog drifts in front of the letters on the front canvas, so it fogs the text
// as much as the sky behind it, and both converge on the mist colour. No
// palette could keep text readable at FOG_MAX_ALPHA and still show fog over
// a pale sky, so the fog layer thins itself over the hero letters and the
// supporting line to this alpha. The palette tests check text contrast here.
export const FOG_TEXT_ALPHA = 0.2;

const DAY: Record<SceneKind, Palette> = {
  clear: {
    skyTop: '#f2a81d',
    skyBottom: '#f7c94e',
    ink: '#1e1405',
    inkSoft: '#3d2a0a',
    mist: '#fbe6a8',
    cloud: '#fff4d6',
  },
  partlyCloudy: {
    skyTop: '#4fb3c8',
    skyBottom: '#8fd2dd',
    ink: '#0a1d24',
    inkSoft: '#11323c',
    mist: '#d8f0f3',
    cloud: '#f3fbfc',
  },
  cloudy: {
    skyTop: '#9a99b4',
    skyBottom: '#b5b4c9',
    ink: '#16152a',
    inkSoft: '#23223d',
    mist: '#e2e1eb',
    cloud: '#d4d3e2',
  },
  fog: {
    skyTop: '#9bada1',
    skyBottom: '#a7b9ad',
    ink: '#0d130f',
    inkSoft: '#161e19',
    mist: '#edf5ef',
    cloud: '#b3c5b9',
  },
  rain: {
    skyTop: '#1f4d58',
    skyBottom: '#2e6270',
    ink: '#f2f7f5',
    inkSoft: '#d5e6e6',
    mist: '#7f9da3',
    cloud: '#376874',
  },
  snow: {
    skyTop: '#cfd6ee',
    skyBottom: '#e9edf8',
    ink: '#191c36',
    inkSoft: '#323762',
    mist: '#f7f8fd',
    cloud: '#f4f6fc',
  },
  storm: {
    skyTop: '#3a3150',
    skyBottom: '#4e4366',
    ink: '#f6f1fb',
    inkSoft: '#ddd3ea',
    mist: '#8a7fa0',
    cloud: '#5c5176',
  },
};

const NIGHT: Record<SceneKind, Palette> = {
  clear: {
    skyTop: '#1a1449',
    skyBottom: '#2b2373',
    ink: '#f3f0ff',
    inkSoft: '#d3ccf5',
    mist: '#5c55a0',
    cloud: '#3b3486',
  },
  partlyCloudy: {
    skyTop: '#122646',
    skyBottom: '#1e3862',
    ink: '#eef4fb',
    inkSoft: '#c9d8ec',
    mist: '#56709a',
    cloud: '#34507c',
  },
  cloudy: {
    skyTop: '#28242d',
    skyBottom: '#37323e',
    ink: '#f3eff5',
    inkSoft: '#d6cfdc',
    mist: '#6e6678',
    cloud: '#4a4452',
  },
  fog: {
    skyTop: '#18221d',
    skyBottom: '#222c27',
    ink: '#f6faf7',
    inkSoft: '#e6ede8',
    mist: '#8c9691',
    cloud: '#333d38',
  },
  rain: {
    skyTop: '#0e2a2f',
    skyBottom: '#163c43',
    ink: '#eaf4f4',
    inkSoft: '#c5dcdd',
    mist: '#5a7c81',
    cloud: '#23505a',
  },
  snow: {
    skyTop: '#2b3652',
    skyBottom: '#3c4868',
    ink: '#f4f6fd',
    inkSoft: '#d6dcf0',
    mist: '#7f8bab',
    cloud: '#505c78',
  },
  storm: {
    skyTop: '#1f0f27',
    skyBottom: '#311a3b',
    ink: '#f7eef9',
    inkSoft: '#dccbe2',
    mist: '#6a5372',
    cloud: '#432a4e',
  },
};

export function paletteFor(kind: SceneKind, isDay: boolean): Palette {
  return (isDay ? DAY : NIGHT)[kind];
}

export const PALETTE_FADE_S = 1.8;

const mixPalette = (a: Palette, b: Palette, t: number): Palette => {
  const out = { ...a };
  for (const k of Object.keys(a) as (keyof Palette)[]) out[k] = mix(a[k], b[k], t);
  return out;
};

// Smoothstep: the blend starts and ends gently, so a scene change never
// visibly lurches at either end.
const ease = (t: number) => t * t * (3 - 2 * t);

export interface PaletteFade {
  update(dt: number, kind: SceneKind, isDay: boolean, reducedMotion: boolean): Palette;
}

// Tracks the palette on screen as scenes change. A new scene starts a fresh
// cross-fade from whatever is showing, even mid-fade, so rapid changes never
// snap. Every layer keeps its own fade; they all see the same inputs and
// timing, so sky, clouds and fog change colour together.
export function createPaletteFade(): PaletteFade {
  let from: Palette | null = null;
  let to: Palette | null = null;
  let current: Palette | null = null;
  let elapsed = 0;

  return {
    update(dt, kind, isDay, reducedMotion) {
      const target = paletteFor(kind, isDay);
      if (!current || reducedMotion) {
        from = to = current = target;
        return current;
      }
      if (target !== to) {
        from = current;
        to = target;
        elapsed = 0;
      }
      if (current !== to) {
        elapsed += dt;
        const t = Math.min(1, elapsed / PALETTE_FADE_S);
        current = t >= 1 ? to : mixPalette(from!, to, ease(t));
      }
      return current;
    },
  };
}
