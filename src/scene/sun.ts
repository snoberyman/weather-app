// Position of the sun along its daytime arc, used to place the sun in the scene
// and to cast the hero letters' shadow away from it.

// Where the sun sits when there is no real clock (a previewed scene): late
// afternoon, low on the right, clear of the left-aligned hero type.
export const DEFAULT_SUN_PROGRESS = 0.8;

// WeatherAPI gives astro times as 'hh:mm AM' and local time as 'YYYY-MM-DD HH:mm'.
function minutesOfDay(clock: string): number | null {
  const m = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i.exec(clock.trim());
  if (!m) return null;
  let hours = Number(m[1]);
  if (m[3]) hours = (hours % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
  return hours * 60 + Number(m[2]);
}

// 0 at sunrise, 1 at sunset, null outside daylight. Polar days/nights come
// through as unparseable astro strings and also yield null.
export function sunProgress(localtime: string, sunrise: string, sunset: string): number | null {
  const now = minutesOfDay(localtime.split(' ')[1] ?? '');
  const rise = minutesOfDay(sunrise);
  const set = minutesOfDay(sunset);
  if (now === null || rise === null || set === null || set <= rise) return null;
  if (now < rise || now > set) return null;
  return (now - rise) / (set - rise);
}

// Longest and shortest horizontal reach of the shadow, in em of the letter, so
// the shadow scales with the type.
const SHADOW_LONG = 0.16;
const SHADOW_SHORT = 0.03;

// The shadow the hero letters cast, in em, for a sun at `progress` along its
// arc. The scene draws the sun rising on the left and setting on the right, so
// the shadow points the other way: right in the morning, left in the evening.
// Elevation is sin(pi * progress): a low sun throws a long, soft shadow and
// the noon sun a short, crisp one that drops almost straight down.
export function sunShadow(progress: number): { x: number; y: number; blur: number } {
  const p = Math.min(1, Math.max(0, progress));
  const elevation = Math.sin(Math.PI * p);
  const reach = SHADOW_SHORT + (SHADOW_LONG - SHADOW_SHORT) * (1 - elevation);
  return {
    x: Math.cos(Math.PI * p) * reach,
    y: 0.02 + 0.02 * elevation,
    blur: 0.01 + 0.05 * (1 - elevation),
  };
}
