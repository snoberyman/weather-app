// Groups WeatherAPI's ~48 condition codes into the 7 visual scenes the canvas
// can draw. A flat lookup table keeps each code's mapping greppable and easy to audit.
import type { Intensity, Precip, SceneCondition, SceneKind } from './types';

const c = (kind: SceneKind, intensity: Intensity, precip: Precip): SceneCondition => ({
  kind,
  intensity,
  precip,
});

const TABLE: Record<number, SceneCondition> = {};
const add = (codes: number[], value: SceneCondition) => {
  for (const code of codes) TABLE[code] = value;
};

add([1000], c('clear', 'light', 'none'));
add([1003], c('partlyCloudy', 'light', 'none'));
add([1006, 1009], c('cloudy', 'moderate', 'none'));
add([1030, 1135, 1147], c('fog', 'moderate', 'none'));
add([1063, 1150, 1153, 1180, 1183, 1240], c('rain', 'light', 'rain'));
add([1186, 1189, 1243], c('rain', 'moderate', 'rain'));
add([1192, 1195, 1246], c('rain', 'heavy', 'rain'));
// Sleet and freezing rain: drawn as rain scenes with snow flecks mixed in.
add([1069, 1072, 1168, 1171, 1198, 1201, 1204, 1207, 1249, 1252], c('rain', 'moderate', 'mixed'));
add([1066, 1210, 1213, 1255], c('snow', 'light', 'snow'));
add([1216, 1219], c('snow', 'moderate', 'snow'));
add([1114, 1117, 1222, 1225, 1258], c('snow', 'heavy', 'snow'));
add([1237, 1261, 1264], c('snow', 'light', 'pellets'));
add([1087], c('storm', 'heavy', 'none'));
add([1273, 1276], c('storm', 'heavy', 'rain'));
add([1279, 1282], c('storm', 'heavy', 'snow'));

// WeatherAPI can add codes at any time; a neutral overcast scene beats a crash.
const FALLBACK = c('cloudy', 'moderate', 'none');

export function mapCondition(code: number): SceneCondition {
  return TABLE[code] ?? FALLBACK;
}
