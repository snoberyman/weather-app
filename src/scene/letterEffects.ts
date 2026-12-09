// Numbers behind the effects the weather has on the hero letters themselves,
// drawn by CSS on the real HTML text rather than on the canvas: wind lean,
// the sun's shadow (see sunShadow in sun.ts), the lightning edge light and
// moonlight. HeroType turns each frame into CSS custom properties with these;
// the colour constants live here so the contrast tests can check them against
// every palette they appear over.

// Most a letter may tilt, in degrees: enough to feel the wind, never enough
// to make a word hard to read.
export const MAX_LEAN_DEG = 4;

// Wind speed, km/h, at which the lean reaches its full range.
const FULL_LEAN_KPH = 60;

// How the lean is split between the shared gust and each letter's own wobble.
const GUST_SHARE = 0.6;
const WOBBLE_SHARE = 1 - GUST_SHARE;

// Tilt, in degrees, for the letter at `index`. `windKph` is signed like the
// rain's wind: positive blows to the right, and a positive angle tips the top
// of the letter to the right (it rotates about its baseline).
//
// The shared gust (-1..1, from the engine) moves the whole word together; it is
// remapped to 0..1 so letters lean with the wind and only return upright in a
// lull. Each letter adds its own wobble: a sine whose phase steps along the
// word, so neighbours are always at different points of the swing and the word
// ripples instead of tilting as one block. The wobble can dip below zero,
// which reads as a letter springing back past upright.
export function letterLean(gust: number, windKph: number, index: number, time: number): number {
  const strength = Math.min(1, Math.abs(windKph) / FULL_LEAN_KPH);
  if (strength === 0) return 0;
  const push = (Math.max(-1, Math.min(1, gust)) + 1) / 2;
  const wobble = Math.sin(time * 2.3 + index * 1.1);
  const lean = MAX_LEAN_DEG * strength * (GUST_SHARE * push + WOBBLE_SHARE * wobble);
  return Math.sign(windKph) * lean;
}

// Peak opacity of the white page overlay when lightning strikes. It sits above
// the hero, so it lightens ink and sky alike; kept low so the strike reads as
// a flash without washing the type out.
export const FLASH_OVERLAY_OPACITY = 0.2;

// The lightning edge light: an electric blue-violet glow around each letter at
// the moment of a strike. Storm ink is near white, so a white glow would melt
// into the letter edges; a saturated, mid-bright colour reads as light on the
// letters while staying darker than the ink. The tests hold hero ink at 3:1
// against sky and cloud under this glow at full strength, with the page flash
// on top.
export const EDGE_LIGHT_COLOR = '#8c9cff';
export const EDGE_LIGHT_ALPHA = 0.35;

// Moonlight on clear and partly cloudy nights: a faint cool halo. Night ink is
// pale, so the halo is kept thin enough that ink still stands 3:1 off it.
export const MOONLIGHT_COLOR = '#c8d6ff';
export const MOONLIGHT_ALPHA = 0.3;

// Strength of the sun shadow, tinted with the ink colour. Clear and partly
// cloudy days have dark ink, so the shadow only darkens what is behind the
// letters; the tests check ink still reads 3:1 where it overlaps.
export const SUN_SHADOW_ALPHA = 0.3;
