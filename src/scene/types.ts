// Shared vocabulary for the weather scene: what to draw (SceneCondition) and
// the live inputs that shape it (SceneParams). Kept separate so the renderer,
// the mapper and the UI all depend on types, not on each other.

export type SceneKind = 'clear' | 'partlyCloudy' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';
export const SCENE_KINDS: readonly SceneKind[] = [
  'clear',
  'partlyCloudy',
  'cloudy',
  'fog',
  'rain',
  'snow',
  'storm',
];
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

// How much of each effect is on screen, eased over time so scenes blend rather
// than switch. 0 is off and 1 is a typical amount; rain and snow reach 2 when heavy.
export interface Levels {
  clouds: number;
  fog: number;
  rain: number;
  snow: number;
  storm: number;
  stars: number;
  sun: number;
}

// Per-frame values the engine publishes for DOM effects on the hero letters.
export interface FrameState {
  time: number; // seconds since the engine started
  gust: number; // -1..1, a slowly varying gust signal
  windKph: number; // signed like the rain's wind: positive blows to the right
  flash: number; // 0..1 lightning brightness
  sunProgress: number | null;
  cloudShadowX: number; // 0..1 position of the cloud shadow sweep, one viewport per cycle
  isDay: boolean;
  // The eased effect levels, so letter effects fade in and out with the scene
  // instead of switching when the condition changes.
  levels: Levels;
}
