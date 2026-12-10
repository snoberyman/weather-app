// Display formatting for hero copy. Kept pure so the unit and glyph rules
// (real minus sign, rounding, em dash for missing) are tested in one place.
import type { Units } from '../app/weatherSlice';

// U+2212, not a hyphen: it matches the width of the plus sign and reads as a
// minus in the large display type.
const MINUS = '−';

// Pass the value already chosen for the unit system (temp_c or temp_f). The
// degree sign is the same in both, so the unit itself is not needed here.
export function formatTemp(value: number | null): string {
  if (value === null) return '—';
  const rounded = Math.round(value);
  return `${rounded < 0 ? MINUS : ''}${Math.abs(rounded)}°`;
}

export function formatWind(kph: number, mph: number, dir: string, units: Units): string {
  const speed = units === 'metric' ? `${Math.round(kph)} km/h` : `${Math.round(mph)} mph`;
  return `${speed} from the ${dir}`;
}

// WeatherAPI's IP lookups sometimes name a place with a numbered suffix, like
// "Mek'erka (1)", to tell apart stations with the same name. The number means
// nothing to a visitor, so it is dropped; other brackets are left alone.
export function cityName(raw: string): string {
  return raw.replace(/\s*\(\d+\)$/, '');
}
