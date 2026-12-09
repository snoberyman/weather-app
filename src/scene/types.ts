// Shared vocabulary for the weather scene: what to draw (SceneCondition) and
// the live inputs that shape it (SceneParams). Kept separate so the renderer,
// the mapper and the UI all depend on types, not on each other.

export type SceneKind = 'clear' | 'partlyCloudy' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';
export type Intensity = 'light' | 'moderate' | 'heavy';
export type Precip = 'none' | 'rain' | 'snow' | 'mixed' | 'pellets';

export interface SceneCondition {
  kind: SceneKind;
  intensity: Intensity;
  precip: Precip;
}

export interface SceneParams extends SceneCondition {
  isDay: boolean;
  windKph: number;
  windDegree: number;
  sunProgress: number | null; // 0 at sunrise … 1 at sunset, null at night
}
