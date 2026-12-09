// Position of the sun along its daytime arc, used to place it in the scene.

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
