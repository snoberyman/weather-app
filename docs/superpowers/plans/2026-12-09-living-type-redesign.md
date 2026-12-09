# Living-Type Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild Live Weather so the searched city's real weather fills the screen and acts on huge hero type (snow settles on the letters, rain splashes off them, fog drifts over them, wind leans them), with a fast city search and the existing forecast data restyled below.

**Architecture:** A framework-agnostic Canvas 2D scene engine (`src/scene/`) runs its own `requestAnimationFrame` loop over two full-viewport canvases (behind and in front of the hero text). It collides particles against a pixel mask built from the real DOM letters. React and Redux only feed it parameters (`SceneParams`) and text elements; the loop never causes React re-renders. Netlify Functions keep the WeatherAPI key server-side and add IP-based first load and city suggestions.

**Tech Stack:** React 19, Vite 6, TypeScript 5.7, Tailwind CSS 4, Redux Toolkit 2, Netlify Functions, WeatherAPI, ApexCharts (restyled), Vitest + Testing Library (new, dev only).

**Spec:** `docs/superpowers/specs/2026-12-09-living-type-redesign-design.md`

## Global Constraints

- No new runtime libraries for the scene. Canvas 2D only, no WebGL. New dev dependencies for testing are allowed.
- The WeatherAPI key stays server-side (`process.env.WEATHER_API_KEY`, `process.env.WEATHER_URL`).
- Target 60 fps; never sustained below 45 fps. Canvas DPR capped at 1.5. Drop a quality tier when frame time stays above 20 ms for about 2 seconds. Pause when the tab is hidden.
- All content is real HTML text. Search and every control are keyboard-operable. Text contrast: at least 4.5:1 for normal text, 3:1 for hero type, over every scene, day and night, including where fog is thickest.
- `prefers-reduced-motion: reduce`: a still frame of the scene, no lightning flashes, no letter lean, no counting numbers; city changes cross-fade quickly.
- Lightning: at most one flash sequence every 4 seconds.
- Fonts: Bricolage Grotesque 700–800 for hero type; Archivo for UI and body. Remove Nanum Gothic.
- Anti-goals: no frosted-glass cards, no thin huge numeral in a card, no photoreal sky gradients as the main visual; no generic fade-and-slide-up on every section.
- **Code is read by recruiters.** Every new file starts with a short header comment saying what the module is for and how it fits. Comment the *why* of every non-obvious algorithm (mask building, collision, settling and melting, quality tiers, transition sequencing). Do not write comments that restate the code. Remove commented-out code.
- Copy is sentence case, plain verbs, no apologies. Fixed strings:
  - Not found: `We couldn't find "<query>". Check the spelling or try a nearby city.`
  - Network: `Couldn't reach the weather service. Check your connection and try again.` with a `Try again` button.
  - Footer privacy line: `Your starting city is estimated from your connection. Nothing is stored.`
- Work happens on branch `feat/living-type-redesign`; it merges only when everything is done.

## Review Focus

1. **Long or accented city names** ("Llanfairpwllgwyngyll", "Montréal", "São Paulo"): the hero must wrap or scale down without overflowing at 375 px, and the mask must rebuild to match. Test in Task 3 (`fitHeroFontSize`) and a manual check in Task 11.
2. **Fast repeated searches** (pick a city, then another before the transition ends): the last pick wins, no stale weather or half-swapped name. Test in Task 8 (`createSequencer`).
3. **Temperatures with a minus sign or three digits** (`−12°`, `104°F`): width changes must rebuild the mask; the minus is a real minus glyph. Test in Task 2 (`formatTemp`) and Task 11 step 4.
4. **Unknown or new condition codes** from WeatherAPI: fall back to cloudy, never crash. Test in Task 1.
5. **First load where the IP lookup fails** (local dev uses 127.0.0.1, VPNs, missing header): falls back to Vancouver. Test in Task 2.

---

## File Structure

```
netlify/functions/
  _shared/http.ts          CORS headers + allowed origins (shared)
  fetchWeather.ts          forecast; empty query → visitor IP → fallback Vancouver
  searchCities.ts          city suggestions (WeatherAPI search.json)
src/
  scene/                   framework-agnostic engine, no React imports
    types.ts               SceneKind, Intensity, Precip, SceneParams, Levels, FrameState
    conditions.ts          WeatherAPI code → scene kind/intensity/precip
    levels.ts              targetLevels, easeLevels
    quality.ts             QualityMonitor, particleBudget, canvasDpr
    textMask.ts            pixel mask of hero letters + collision helpers
    sun.ts                 sunProgress, sunShadow
    color.ts               hex parse, mix, contrastRatio
    palettes.ts            day/night palette per kind, FOG_MAX_ALPHA
    engine.ts              createSceneEngine: loop, canvases, layers, frame callbacks
    layers/sky.ts clouds.ts fog.ts celestial.ts rain.ts snow.ts lightning.ts
  app/
    store.ts               store + units persistence
    weatherSlice.ts        data, status, error, units, preview; loadWeather thunk
    selectors.ts           selectSceneParams, selectHero
  services/weatherService.ts  fetchWeatherData, searchCities, errorMessageFor
  types/weatherTypes.ts    extended API types
  components/
    WeatherScene.tsx       owns canvases + engine lifecycle
    HeroType.tsx           city + temperature split into letter spans; applies FrameState
    TopBar.tsx SearchBox.tsx UnitToggle.tsx PreviewMenu.tsx Footer.tsx
  features/details/        HourlyStrip, ThreeDay, WindChart, RainChart, hours.ts
  hooks/useCountUp.ts useReducedMotion.ts useDebouncedValue.ts
  lib/sequencer.ts         createSequencer (latest-wins async steps)
  lib/format.ts            formatTemp, formatWind
  App.tsx main.tsx index.css
tests live next to code as *.test.ts(x)
```

Deleted at the end (Task 10): `src/components/{header,unitSelector,weatherBox,weatherInput,footer/footer.tsx}`, `src/features/{mainInput,mainOutput,dayForecast,rainGraph,windGraph}`, `public/Loading_icon.gif`.

---

### Task 1: Test tooling and condition mapping

**Files:**
- Modify: `package.json` (dev deps + `"test": "vitest run"`), `vite.config.ts` (add `test: { environment: 'jsdom', setupFiles: ['src/test/setup.ts'] }` via `/// <reference types="vitest/config" />`)
- Create: `src/test/setup.ts` (imports `@testing-library/jest-dom/vitest`)
- Create: `src/scene/types.ts`, `src/scene/conditions.ts`
- Test: `src/scene/conditions.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type SceneKind = 'clear' | 'partlyCloudy' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';
  export type Intensity = 'light' | 'moderate' | 'heavy';
  export type Precip = 'none' | 'rain' | 'snow' | 'mixed' | 'pellets';
  export interface SceneCondition { kind: SceneKind; intensity: Intensity; precip: Precip }
  export interface SceneParams extends SceneCondition {
    isDay: boolean; windKph: number; windDegree: number;
    sunProgress: number | null; // 0 at sunrise … 1 at sunset, null at night
  }
  export function mapCondition(code: number): SceneCondition;
  ```

- [ ] **Step 1: Install dev deps**: `npm i -D vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom`
- [ ] **Step 2: Write the failing tests** — `conditions.test.ts`, one `it.each` per spec table row:
  - `1000 → {kind:'clear', precip:'none'}`; `1003 → partlyCloudy`; `1006, 1009 → cloudy`; `1030, 1135, 1147 → fog`
  - `1063,1150,1153,1180,1183,1240 → rain/light/rain`; `1186,1189,1243 → rain/moderate`; `1192,1195,1246 → rain/heavy`
  - `1069,1072,1168,1171,1198,1201,1204,1207,1249,1252 → rain, precip 'mixed'`
  - `1066,1210,1213,1216,1219,1255 → snow` (1066/1210/1213/1255 light, 1216/1219 moderate); `1114,1117,1222,1225,1258 → snow/heavy`
  - `1237,1261,1264 → snow/light, precip 'pellets'`
  - `1087 → storm, precip 'none'`; `1273, 1276 → storm, precip 'rain'`; `1279, 1282 → storm, precip 'snow'`
  - `9999 → cloudy/moderate/none` (unknown code fallback)
- [ ] **Step 3: Run** `npx vitest run src/scene/conditions.test.ts` — expect FAIL (module missing).
- [ ] **Step 4: Implement** `types.ts` and `mapCondition` as a lookup table (`Record<number, SceneCondition>`) with the fallback. Header comment explains that WeatherAPI's ~48 codes are grouped into 7 visual scenes.
- [ ] **Step 5: Run** the tests — PASS. Run `npm run build` — PASS.
- [ ] **Step 6: Commit** `feat(scene): add test tooling and WeatherAPI condition mapping`

### Task 2: Data layer (functions, service, slice, selectors)

**Files:**
- Create: `netlify/functions/_shared/http.ts`, `netlify/functions/searchCities.ts`
- Modify: `netlify/functions/fetchWeather.ts`, `src/types/weatherTypes.ts`, `src/services/weatherService.ts`, `src/app/weatherSlice.ts`, `src/app/store.ts`
- Create: `src/app/selectors.ts`, `src/scene/sun.ts`, `src/lib/format.ts`
- Test: `src/lib/format.test.ts`, `netlify/functions/fetchWeather.test.ts`, `src/services/weatherService.test.ts`, `src/app/weatherSlice.test.ts`, `src/app/selectors.test.ts`, `src/scene/sun.test.ts`

**Interfaces:**
- Consumes: `mapCondition`, `SceneParams`, `SceneKind` (Task 1).
- Produces:
  ```ts
  // http.ts
  export const ALLOWED_ORIGINS: string[]; // 'http://localhost:5173','http://localhost:8888','https://live-weather-api-calls.netlify.app' (no trailing slash)
  export function corsHeaders(origin: string | undefined): Record<string, string>;
  export const FALLBACK_CITY = 'Vancouver';
  // fetchWeather.ts
  export function resolveQuery(query: unknown, ip: string | undefined): string; // trimmed query, else ip, else FALLBACK_CITY
  // weatherTypes.ts: Current gains condition.code:number, is_day:0|1, wind_kph, wind_mph, wind_degree, wind_dir:string, feelslike_c, feelslike_f;
  //                  ForecastDay gains astro:{sunrise:string; sunset:string}; HourData gains condition:{text;icon;code}
  // weatherService.ts
  export interface CitySuggestion { id: number; name: string; region: string; country: string }
  export class WeatherError extends Error { status: number | null; query: string }
  export function fetchWeatherData(query?: string): Promise<WeatherData>; // POST {} when query is undefined
  export function searchCities(query: string, signal?: AbortSignal): Promise<CitySuggestion[]>;
  export function errorMessageFor(err: WeatherError): string;
  // weatherSlice.ts
  export type Units = 'metric' | 'imperial';
  export interface WeatherState { data: WeatherData | null; status: 'idle'|'loading'|'ready'|'error'; error: { message: string; retryable: boolean } | null; lastQuery: string | undefined; units: Units; preview: { kind: SceneKind; isDay: boolean } | null }
  // rejected thunk payload: { message: errorMessageFor(err), retryable: err.status === null }
  export const loadWeather: AsyncThunk<WeatherData, string | undefined, {}>;
  export const { setUnits, setPreview, clearPreview } // actions
  // store.ts: export type RootState; export type AppDispatch; export const useAppDispatch, useAppSelector
  // sun.ts
  export function sunProgress(localtime: string, sunrise: string, sunset: string): number | null; // 'YYYY-MM-DD HH:mm', 'hh:mm AM'
  // selectors.ts
  export function selectSceneParams(s: RootState): SceneParams | null;
  export function selectHero(s: RootState): { city: string; temp: string; line: string } | null; // line: 'Light rain, feels like 7°. Wind 12 km/h from the SW'
  // lib/format.ts
  export function formatTemp(value: number | null, units: Units): string; // U+2212 minus, '°'; null → '—'
  export function formatWind(kph: number, mph: number, dir: string, units: Units): string; // '12 km/h from the SW'
  ```

- [ ] **Step 1: Write failing tests**
  - `fetchWeather.test.ts` (mock `axios` with `vi.mock`): `resolveQuery('  Paris ', '1.2.3.4') === 'Paris'`; `resolveQuery('', '1.2.3.4') === '1.2.3.4'`; `resolveQuery(undefined, undefined) === 'Vancouver'`. Handler with empty body `{}` and header `x-nf-client-connection-ip: 127.0.0.1`: first axios call rejects with 400 → handler retries with `q: 'Vancouver'` and returns 200. Handler with `{query:'Nowhereville'}` and axios 400 `{error:{message:'No matching location found.'}}` → returns 400 with that message (no fallback for a typed query). `corsHeaders('https://live-weather-api-calls.netlify.app')['Access-Control-Allow-Origin']` equals that origin; unknown origin → `''`.
  - `weatherService.test.ts` (mock `fetch`): `errorMessageFor(new WeatherError('x', 400, 'Vancuver'))` → `We couldn't find "Vancuver". Check the spelling or try a nearby city.`; status `null` → network copy; `searchCities('va')` POSTs `{query:'va'}` to `searchCities` function and maps rows to `CitySuggestion`.
  - `weatherSlice.test.ts`: `loadWeather.pending` → status `loading`, data unchanged; `fulfilled` → status `ready`, error null; `rejected` with 400 → `retryable:false`, with network error → `retryable:true`; `setUnits('imperial')`; `setPreview({kind:'snow',isDay:false})` then `clearPreview()` → null.
  - `sun.test.ts`: sunrise `06:00 AM`, sunset `06:00 PM`: at `12:00` → `0.5`; at `05:59` → `null`; at `18:30` → `null`; at `06:00` → `0`.
  - `format.test.ts`: `formatTemp(-12, 'metric') === '−12°'`, `formatTemp(null, 'metric') === '—'`, imperial reads the `_f` value passed in; `formatWind(12, 7, 'SW', 'metric') === '12 km/h from the SW'`, imperial → `'7 mph from the SW'`.
  - `selectHero` with Vancouver, 9 °C, feels 7, 'Light rain', 12 km/h SW → `{city:'Vancouver', temp:'9°', line:'Light rain, feels like 7°. Wind 12 km/h from the SW'}`.
  - `selectors.test.ts`: with data code 1183, `is_day 1`, wind 12/225 → `{kind:'rain', intensity:'light', precip:'rain', isDay:true, windKph:12, windDegree:225, sunProgress:<number>}`; with `preview {kind:'snow', isDay:false}` → kind `snow`, precip `snow`, isDay false, `sunProgress null`, wind still real; with `data null` → `null`.
- [ ] **Step 2: Run** `npx vitest run netlify src/services src/app src/scene/sun.test.ts` — FAIL.
- [ ] **Step 3: Implement** `http.ts`; refactor `fetchWeather.ts` to use it (this fixes the trailing-slash CORS bug), read `event.headers['x-nf-client-connection-ip']`, and fall back to `FALLBACK_CITY` only when the query was empty. Implement `searchCities.ts` (POST `{query}`, requires ≥ 2 chars, calls `${WEATHER_URL}/search.json`). Picking a suggestion later queries `id:<id>`.
- [ ] **Step 4: Implement** types, service, slice (`createAsyncThunk` with `rejectWithValue` carrying `{message, status}`), selectors (preview's kind maps to a representative condition: rain→light rain, storm→storm+rain, snow→moderate snow, others precip none). Move units into Redux; `store.ts` reads initial units from `localStorage['lw-units']` and writes on change via `store.subscribe`. Add typed hooks.
- [ ] **Step 5: Run** tests — PASS. `npm run build` will fail in old components that read the old state shape; keep them compiling by pointing their selectors at `state.weather.data` with optional chaining (they are deleted in Task 10).
- [ ] **Step 6: Manual check**: `netlify dev`, then `curl -X POST localhost:8888/.netlify/functions/fetchWeather -d "{}"` returns Vancouver JSON; `-d "{\"query\":\"van\"}"` against `searchCities` returns suggestions.
- [ ] **Step 7: Commit** `feat(data): IP first load, city search function, extended weather state`

### Task 3: Engine core, text mask and hero alignment (riskiest part first)

**Files:**
- Create: `src/scene/levels.ts`, `src/scene/quality.ts`, `src/scene/textMask.ts`, `src/scene/engine.ts`
- Create: `src/components/WeatherScene.tsx`, `src/components/HeroType.tsx`, `src/hooks/useReducedMotion.ts`
- Modify: `src/App.tsx` (render `WeatherScene` + `HeroType` above the old UI), `index.html` (fonts: Bricolage Grotesque `opsz,wght@12..96,400..800`, Archivo `wdth,wght@62..125,400..700`)
- Test: `src/scene/levels.test.ts`, `src/scene/quality.test.ts`, `src/scene/textMask.test.ts`, `src/components/HeroType.test.tsx`

**Interfaces:**
- Consumes: `SceneParams` (Task 1), `selectSceneParams` (Task 2).
- Produces:
  ```ts
  // types.ts additions
  export interface Levels { clouds: number; fog: number; rain: number; snow: number; storm: number; stars: number; sun: number } // each 0..1+ (rain/snow up to 2 for heavy)
  export interface FrameState { time: number; gust: number /* -1..1 */; windKph: number; flash: number /* 0..1 */; sunProgress: number | null; cloudShadowX: number /* 0..1 */ }
  // levels.ts
  export function targetLevels(p: SceneParams): Levels;
  export function easeLevels(cur: Levels, target: Levels, dt: number, rate?: number /*0.9*/): Levels;
  export const ZERO_LEVELS: Levels;
  // quality.ts
  export type Tier = 0 | 1 | 2; // 2 = full
  export class QualityMonitor { tier: Tier; constructor(thresholdMs?: number /*20*/, windowMs?: number /*2000*/); sample(frameMs: number, now: number): Tier }
  export function particleBudget(area: number, tier: Tier): number; // area/1500 × [0.35, 0.6, 1][tier]
  export function canvasDpr(deviceDpr: number): number; // min(dpr, 1.5)
  // textMask.ts
  export interface TextMask { readonly width: number; readonly height: number; isSolid(x: number, y: number): boolean; markSolid(x: number, y: number, r: number): void; reset(): void; topEdgeAt(x: number, fromY: number): number | null }
  export function maskFromAlpha(alpha: Uint8ClampedArray, w: number, h: number, scale: number, threshold?: number): TextMask;
  export function buildTextMask(letters: HTMLElement[], vw: number, vh: number, scale: number): TextMask;
  // engine.ts
  export interface Layer { update(dt: number, c: LayerContext): void; draw(back: CanvasRenderingContext2D, front: CanvasRenderingContext2D, c: LayerContext): void; clear?(): void }
  export interface LayerContext { width: number; height: number; time: number; params: SceneParams; levels: Levels; mask: TextMask | null; budget: number; reducedMotion: boolean }
  export interface SceneEngine {
    setParams(p: SceneParams): void;
    setLetters(letters: HTMLElement[]): void; // rebuilds mask
    refreshMask(): void;
    clearWeather(ms?: number /*500*/): Promise<void>; // eases levels to zero
    setReducedMotion(on: boolean): void;
    onFrame(cb: (f: FrameState) => void): () => void;
    destroy(): void;
  }
  export function createSceneEngine(back: HTMLCanvasElement, front: HTMLCanvasElement, opts: { reducedMotion: boolean; layers: Layer[] }): SceneEngine;
  // HeroType.tsx
  export function fitHeroFontSize(textLength: number, viewportWidth: number): number; // px
  // <HeroType city temp line onLetters={(els)=>void} />: each glyph is <span class="glyph"><span class="glyph-inner">X</span></span>;
  // effects transform only .glyph-inner, the mask measures .glyph (layout box, unaffected by transforms)
  ```

- [ ] **Step 1: Write failing tests**
  - `levels.test.ts`: `targetLevels` for heavy rain → `rain === 2`, `clouds === 1`; clear day → `sun === 1, stars === 0`; clear night → `stars === 1, sun === 0`; fog → `fog === 1`. `easeLevels` with `dt=0` returns equal values; with large dt reaches target; never overshoots.
  - `quality.test.ts`: 2.1 s of 25 ms samples drops tier 2 → 1; a single 40 ms spike does not drop; 16 ms samples keep tier; tier never goes below 0. `canvasDpr(3) === 1.5`. `particleBudget(1500*1000, 2) === 1000`.
  - `textMask.test.ts`: 4×4 alpha with one opaque pixel at (2,1): `isSolid(2,1)` true, `(0,0)` false, out-of-bounds false; with `scale 2` coordinates are divided; `markSolid(0,0,1)` then `isSolid(0,0)` true; `reset()` restores original; `topEdgeAt(2, 0) === 1`.
  - `HeroType.test.tsx`: renders "Montréal" as 8 `.glyph` spans with accessible name "Montréal" on the container (`aria-label`, glyph spans `aria-hidden`); `fitHeroFontSize(8, 375) <= 375 / (8 * 0.62)`; `fitHeroFontSize(20, 1440)` smaller than `fitHeroFontSize(8, 1440)`; max 220 px.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** `levels.ts`, `quality.ts` (rolling window of samples; drop a tier when the window average exceeds the threshold; header comment explains why it never climbs back: avoids oscillation).
- [ ] **Step 4: Implement** `textMask.ts`. `buildTextMask` draws each glyph into an offscreen canvas at its `.glyph` `getBoundingClientRect()`, using the computed font (`font-weight font-size font-family`) and baseline `rect.top + (rect.height - (fontBoundingBoxAscent + fontBoundingBoxDescent)) / 2 + fontBoundingBoxAscent`, then calls `maskFromAlpha`. Comment why per-glyph drawing avoids canvas/DOM letter-spacing and kerning drift.
- [ ] **Step 5: Implement** `engine.ts`: two canvases sized to viewport × `canvasDpr`; loop eases levels, updates and draws layers, samples `QualityMonitor`, emits `FrameState`; pauses on `visibilitychange`; reduced motion renders one frame per param change with `dt = 0` after jumping levels to target. `ResizeObserver` + `document.fonts.ready` trigger `refreshMask`.
- [ ] **Step 6: Implement** `WeatherScene.tsx` (creates engine on mount, `setParams` from `selectSceneParams`, destroys on unmount; canvases `position: fixed; inset: 0; pointer-events: none`, back at `z-index: 0`, front at `z-index: 2`, hero at `1`), `HeroType.tsx`, `useReducedMotion`.
- [ ] **Step 7: Add a debug overlay**: with `?debug=mask` in the URL, the front canvas paints the mask in magenta at 40% opacity.
- [ ] **Step 8: Run** tests — PASS. **Manual proof**: `netlify dev`, open `?debug=mask`, check the magenta mask sits exactly on the letters at 375, 768 and 1440 px widths and after resizing, for "Montréal", "São Paulo", and `−12°`. Record a screenshot of each in the PR description. Stop and report if misaligned by more than 1 px.
- [ ] **Step 9: Commit** `feat(scene): engine core, quality tiers and text mask aligned to hero type`

### Task 4: Palettes and background layers (sky, clouds, fog, sun, stars)

**Files:**
- Create: `src/scene/color.ts`, `src/scene/palettes.ts`, `src/scene/layers/{sky,clouds,fog,celestial}.ts`
- Test: `src/scene/color.test.ts`, `src/scene/palettes.test.ts`

**Interfaces:**
- Consumes: `Layer`, `LayerContext` (Task 3), `sunProgress` (Task 2).
- Produces:
  ```ts
  export function contrastRatio(a: string, b: string): number; // WCAG, hex input
  export function mix(a: string, b: string, t: number): string;
  export interface Palette { skyTop: string; skyBottom: string; ink: string; inkSoft: string; mist: string; cloud: string }
  export function paletteFor(kind: SceneKind, isDay: boolean): Palette;
  export const FOG_MAX_ALPHA: number;
  export function createSkyLayer(): Layer; createCloudsLayer(): Layer; createFogLayer(): Layer; createCelestialLayer(): Layer;
  ```
  Palettes are stylised flat colour fields (anti-goal: no photoreal gradient). Sky layer cross-fades palettes over 1.8 s and exposes the current `ink` to the page by setting `--ink` and `--ink-soft` on `document.documentElement`.

- [ ] **Step 1: Write failing tests**: `contrastRatio('#000000','#ffffff') ≈ 21`; `mix('#000000','#ffffff',0.5) === '#808080'`. `palettes.test.ts` loops all 7 kinds × day/night: `contrastRatio(ink, skyTop) >= 4.5` and `contrastRatio(ink, skyBottom) >= 4.5`; `contrastRatio(inkSoft, skyTop) >= 4.5`; for fog: `contrastRatio(ink, mix(skyBottom, mist, FOG_MAX_ALPHA)) >= 3`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** `color.ts`, `palettes.ts` (choose values until tests pass).
- [ ] **Step 4: Implement layers.** Clouds: three parallax layers of browser-generated noise (SVG `feTurbulence` with `stitchTiles='stitch'`, rasterised once into an `ImageBitmap`), drift speed `4 + windKph × 2.2` px/s × depth factor; far layers slower. Fog: two noise layers on the **front** canvas, masked to the bottom 60% of the viewport, alpha capped at `FOG_MAX_ALPHA`. Celestial: sun glow positioned along an arc by `sunProgress`; stars (count ∝ area) twinkle at individual rates; static under reduced motion.
- [ ] **Step 5: Register** layers in `WeatherScene` (order: sky, celestial, clouds on back; fog on front). Run tests — PASS. Visual check in browser with `?debug=mask` off for each kind via Redux DevTools or a temporary preview dispatch.
- [ ] **Step 6: Commit** `feat(scene): stylised sky palettes, clouds, fog, sun and stars`

### Task 5: Precipitation and lightning interacting with the letters

**Files:**
- Create: `src/scene/layers/{rain,snow,lightning}.ts`
- Test: `src/scene/layers/snow.test.ts`, `src/scene/layers/lightning.test.ts`, `src/scene/layers/rain.test.ts`

**Interfaces:**
- Consumes: `Layer`, `LayerContext`, `TextMask` (Task 3).
- Produces: `createRainLayer(): Layer`, `createSnowLayer(): Layer`, `createLightningLayer(onStrike: () => void): Layer`, `nextStrikeDelay(rand?: () => number): number` (4–10 s), `MELT_THRESHOLD` (settled-flake count that triggers a melt), `stepFlake(f, dt, windKph, mask): 'falling' | 'settled' | 'gone'`, `stepDrop(d, dt, windKph, mask): 'falling' | 'splash' | 'gone'`.

Behaviour (from the spec table):
- Rain: three depths, length/speed/alpha grow with depth; slant = `windKph × 14 × depth` px/s; near drops hitting a solid mask pixel splash (ring + two droplets); about 1 in 12 letter hits spawns a bead that runs down the letter's side (follows `isSolid` edge downward) and drips off. Heavy rain: longer drops, more of them, spray streaks near the ground when `windKph > 20`. Mixed precip: rain plus 15% flakes. Pellets: small fast flakes that bounce once instead of settling.
- Snow: flakes sway on their own sine wave; near flakes (depth > 0.55) that hit a solid pixel settle — draw into a persistent front-canvas accumulation bitmap and `markSolid` so later flakes stack. At `MELT_THRESHOLD` the pile fades out over 2 s, then `mask.reset()` (so piles never bury the text).
- Lightning: only when `kind === 'storm'` and not reduced motion. Branching bolt by random midpoint displacement; `onStrike` triggers the page flash and the edge-light (Task 6). `nextStrikeDelay` ≥ 4 s.
- All particle counts come from `ctx.budget`.

- [ ] **Step 1: Write failing tests** with a hand-built `maskFromAlpha` containing a solid 10×10 block at (50,50):
  - `stepFlake` above the block with zero wind → after enough steps returns `'settled'` at y≈49; a flake at x=5 falls to `'gone'` at the bottom.
  - Snow layer: after `MELT_THRESHOLD` settles, the next update starts melting; after 2 s more the mask is reset (`isSolid` false where a flake had been marked).
  - `stepDrop` hitting the block returns `'splash'`; drop slant: after 1 s with wind 30 the drop's x moved right.
  - `nextStrikeDelay(() => 0) === 4`, `nextStrikeDelay(() => 0.999) < 10`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** the three layers with header comments explaining the settle/melt cycle and why collisions read a pixel mask instead of glyph outlines.
- [ ] **Step 4: Register** layers; run tests — PASS; visual check for light rain, heavy rain, snow, storm at 375 and 1440 px.
- [ ] **Step 5: Perf check**: Chrome DevTools Performance, 4× CPU throttle, 375 px viewport, heavy rain and heavy snow for 10 s: no sustained drop below 45 fps (tier drop allowed). Note the numbers in the commit message.
- [ ] **Step 6: Commit** `feat(scene): rain, snow and lightning that collide with the hero letters`

### Task 6: Letter effects in the DOM (lean, sun shadow, cloud shadow, edge light, moonlight)

**Files:**
- Modify: `src/components/HeroType.tsx`, `src/index.css`
- Test: `src/scene/sun.test.ts` (extend), `src/components/HeroType.test.tsx` (extend)

**Interfaces:**
- Consumes: `FrameState`, `SceneEngine.onFrame` (Task 3).
- Produces:
  ```ts
  export function sunShadow(progress: number): { x: number; y: number; blur: number }; // long and to the right at sunrise, short at noon, long and to the left at sunset
  export function letterLean(gust: number, windKph: number, index: number, time: number): number; // degrees, |result| <= 4
  ```
  `HeroType` subscribes to `onFrame` and writes CSS custom properties on its root via a ref (`--shadow-x`, `--shadow-y`, `--shadow-blur`, `--flash`, `--cloud-x`) and `--lean` on each `.glyph-inner`. No React state updates per frame.

- [ ] **Step 1: Write failing tests**: `sunShadow(0).x > 0`, `sunShadow(1).x < 0`, `|sunShadow(0.5).x| < |sunShadow(0).x|`; `letterLean` stays within ±4 for wind 0–120 and is 0 at wind 0; adjacent letters differ (individual lean). HeroType: after a mocked `onFrame` callback with `gust 1, windKph 40`, glyph-inner style has a non-zero `--lean`; with reduced motion it stays `0deg`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement**. Sun shadow is a `text-shadow` built from the vars (day, clear/partly cloudy only); cloud shadow is a moving `background-clip: text` gradient overlay; edge light is a brief `text-shadow` glow scaled by `--flash`; moonlight is a faint cool glow on clear nights.
- [ ] **Step 4: Run** tests — PASS. Visual check each condition.
- [ ] **Step 5: Commit** `feat(hero): wind lean, sun and cloud shadows, lightning edge light`

### Task 7: Top bar — search with suggestions, units, errors, first load

**Files:**
- Create: `src/components/TopBar.tsx`, `src/components/SearchBox.tsx`, `src/components/UnitToggle.tsx`, `src/hooks/useDebouncedValue.ts`
- Modify: `src/App.tsx` (dispatch `loadWeather()` with no query on mount)
- Test: `src/components/SearchBox.test.tsx`, `src/components/UnitToggle.test.tsx`

**Interfaces:**
- Consumes: `searchCities`, `loadWeather`, `setUnits`, `errorMessageFor` (Task 2).
- Produces: `<TopBar />`, `<SearchBox />`, `<UnitToggle />`; `useDebouncedValue<T>(value: T, ms: number): T`.

SearchBox is an ARIA 1.2 combobox: `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`; listbox options `role="option"`. Suggestions after 2 characters, debounced 250 ms, previous request aborted. Enter with no highlighted option searches the typed text. While loading, the input shows a small inline progress indicator and `aria-busy`. Errors render below the box with `role="alert"`; retryable errors show `Try again` (re-dispatches `lastQuery`).

- [ ] **Step 1: Write failing tests** (mock `searchCities`, fake timers):
  - Typing "v" → no call; "va" → one call after 250 ms, none before.
  - Suggestions render as options; ArrowDown highlights the first (`aria-activedescendant` set); Enter dispatches `loadWeather('id:<id>')` and closes the list; Escape closes without dispatch.
  - Submitting "Vancuver" when the thunk rejects with 400 shows the not-found copy exactly; a network rejection shows the network copy and a `Try again` button that re-dispatches.
  - UnitToggle: two buttons `°C` and `°F` with `aria-pressed`; clicking `°F` sets imperial and `localStorage['lw-units'] === 'imperial'`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement**. **Step 4: Run** — PASS. Manual: first load in `netlify dev` shows Vancouver (local IP fallback).
- [ ] **Step 5: Commit** `feat(search): city suggestions, unit toggle, clear errors, first load from IP`

### Task 8: City change transition and counting temperature

**Files:**
- Create: `src/lib/sequencer.ts`, `src/hooks/useCountUp.ts`
- Modify: `src/components/WeatherScene.tsx`, `src/components/HeroType.tsx`
- Test: `src/lib/sequencer.test.ts`, `src/hooks/useCountUp.test.ts`, `src/components/HeroType.test.tsx` (extend)

**Interfaces:**
- Consumes: `SceneEngine.clearWeather`, `setParams`, `setLetters` (Task 3).
- Produces:
  ```ts
  export function createSequencer(): { run(steps: Array<(signal: AbortSignal) => Promise<void> | void>): Promise<'done' | 'cancelled'> };
  export function letterStagger(count: number): number[]; // ms delays, last <= 600 - 250 (letter anim 250 ms)
  export function useCountUp(target: number, ms?: number /*700*/, disabled?: boolean): number;
  ```
  Sequence on city change (whole thing < 1.5 s): `clearWeather(500)` → swap glyphs with `letterStagger` (outgoing letters drop and fade, incoming rise in) → `setLetters` + `setParams(new)` → temperature counts from the old value. Reduced motion: 200 ms cross-fade, no count. A new run cancels the previous at the next step boundary.

- [ ] **Step 1: Write failing tests**: sequencer — starting run B while A is between steps makes A resolve `'cancelled'` and its later steps never execute; B resolves `'done'`. `letterStagger(30)` last value ≤ 350 and is non-decreasing; `letterStagger(1)` is `[0]`. `useCountUp` with fake timers reaches the target at 700 ms, returns target immediately when disabled. HeroType: re-rendering with a new city keeps an accessible name equal to the new city after the sequence.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement**. **Step 4: Run** — PASS. Manual: search two cities quickly; the last one wins cleanly.
- [ ] **Step 5: Commit** `feat(hero): signature city transition with interruptible sequencing`

### Task 9: Preview other weather

**Files:**
- Create: `src/components/PreviewMenu.tsx`
- Modify: `src/App.tsx`
- Test: `src/components/PreviewMenu.test.tsx`

**Interfaces:**
- Consumes: `setPreview`, `clearPreview`, `SceneKind` (Tasks 1–2).
- Produces: `<PreviewMenu />` — a disclosure button `Preview other weather` (bottom right of the hero) opening a list of 7 scenes (labels: Sunny, Partly cloudy, Cloudy, Fog, Rain, Snow, Thunderstorm) and a Day / Night switch. While previewing, the button reads `Previewing: <Scene> (<day|night>)` and the menu shows `Back to live weather`. The hero supporting line and details keep real data.

- [ ] **Step 1: Write failing tests**: opening the menu and choosing Snow with Night dispatches `setPreview({kind:'snow', isDay:false})`; label updates to `Previewing: Snow (night)`; `Back to live weather` dispatches `clearPreview`; Escape closes and returns focus to the button; menu items reachable by Tab.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement**. **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(preview): let visitors play any weather scene over the current city`

### Task 10: Details section, footer, cleanup

**Files:**
- Create: `src/features/details/{Details,HourlyStrip,ThreeDay,WindChart,RainChart}.tsx`, `src/features/details/hours.ts`, `src/components/Footer.tsx`
- Modify: `src/App.tsx` (final layout: `WeatherScene`, `TopBar`, hero section with `HeroType` + supporting line + `PreviewMenu`, `Details`, `Footer`), `src/index.css` (tokens; remove Nanum Gothic and old theme colours), `index.html` (remove the Google Maps `frame-src` CSP meta)
- Delete: files listed in File Structure
- Test: `src/features/details/hours.test.ts`

**Interfaces:**
- Consumes: `formatTemp`, `selectHero`, `useAppSelector` (Task 2).
- Produces: `nextHours(forecast: Forecast, localtime: string, count: number): HourData[]` — the next `count` hours starting at the current local hour, spanning into the next day.

Replaces the four fixed "Temp @" boxes (which is where the 7 PM/hour-15 bug lived) with a scrollable next-24-hours strip. Details sit on a calm surface (solid, slightly translucent panel tinted from the palette — no frosted glass) so data reads clearly; the scene does not collide with them. ApexCharts stays, restyled: Archivo font, palette ink colours, no titles inside the charts (section headings are HTML). Charts and units react to `units`.

- [ ] **Step 1: Write failing tests**: `nextHours` with localtime `2026-12-09 22:15` and count 24 → first item time `2026-12-09 22:00`, third item `2026-12-10 00:00`, length 24; at `00:05` → starts at hour 0 of day 0. A test that the hour at 19:00 shows the 19:00 temperature (regression for the old bug).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** details and footer (footer: `Powered by WeatherAPI` link + the privacy line). Delete the old components and the GIF; remove the hover unit menu.
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run build` — all PASS, no unused files (`git grep -n "weatherBox\|Loading_icon\|Nanum"` returns nothing).
- [ ] **Step 5: Commit** `feat(details): restyled forecast and charts; remove old UI and map`

### Task 11: Performance, accessibility and responsive pass

**Files:** fixes only, wherever found.

- [ ] **Step 1: Performance**: DevTools, 4× CPU throttle, at 375 px and 1440 px, run every scene day and night via the preview menu for 10 s each. Pass: no sustained frame rate below 45 fps; tier drops logged in console only under `?debug=perf`. Confirm the loop stops when the tab is hidden (Performance panel shows no frames).
- [ ] **Step 2: Reduced motion**: DevTools Rendering → emulate `prefers-reduced-motion: reduce`. Every scene is a still frame, no flashes, no lean, temperature does not count, city change cross-fades.
- [ ] **Step 3: Keyboard and screen reader**: complete a search, toggle units, preview a scene and go back using only the keyboard; focus is always visible. Lighthouse accessibility score ≥ 95.
- [ ] **Step 4: Responsive and edge names**: at 320, 375, 768, 1440 px check "Llanfairpwllgwyngyll", "São Paulo", "Montréal", `−12°`, `104°F`: no overflow, mask aligned (`?debug=mask`).
- [ ] **Step 5: Real phone**: deploy a Netlify preview (`netlify deploy` without `--prod`) and check on the owner's phone.
- [ ] **Step 6: Commit** fixes: `fix: performance and accessibility pass`

### Task 12: README

**Files:** Modify `README.md`

- [ ] **Step 1: Rewrite** with sections: what it is (one paragraph + a GIF/screenshot placeholder path `docs/media/hero.gif` the owner records), live link, how it works (scene engine diagram in text: data → `SceneParams` → engine → layers → mask), the letter effects table, accessibility and performance choices (contrast rules, reduced motion, quality tiers, DPR cap), project structure, running locally (`npm install`, `.env` with `WEATHER_API_KEY` and `WEATHER_URL`, `netlify dev`, `npm test`), and "Built with AI": designed and built together with an AI coding assistant (Claude Code), with the owner directing the design decisions.
- [ ] **Step 2: Check** every command in the README runs as written.
- [ ] **Step 3: Commit** `docs: rewrite README for the redesign`
