# Live Weather

Live Weather shows the weather for a city as huge type. There is no weather card. The city name and temperature fill the first screen, and the real conditions act on the letters: snow settles on them, rain splashes off them, fog drifts across their lower half, and wind makes them lean. The sky, clouds and particles behind them come from live WeatherAPI data for the city, day or night. The site opens on the visitor's own city, estimated from their connection with no permission prompt. Below the first screen are the next 24 hours, a three-day forecast, and wind and rain charts.

<!-- Hero recording goes here once captured: ![Live Weather: the city name under falling snow](docs/media/hero.gif) -->

[Live site](https://live-weather-api-calls.netlify.app/). The link shows the site as currently deployed. The redesign described here lives on the `feat/living-type-redesign` branch until it merges.

## How the weather acts on the type

| Scene | Effect on the hero letters |
|---|---|
| Snow | Flakes settle on letter tops and pile up, then slowly melt so they never bury the text |
| Rain, heavy rain | Drops splash off letter tops, and beads run down letter sides |
| Storm | Rain plus branching lightning that briefly edge-lights the letters, at most one flash sequence every 4 seconds |
| Fog | Mist drifts in front of the lower part of the letters, with its opacity capped to keep the type readable |
| Wind (any scene) | Letters lean and spring back individually in gusts, a few degrees at most |
| Clear day | The letters cast a long shadow that moves with the sun's position for the city's local time |
| Cloudy | Soft cloud shadows sweep across the type |
| Clear night | Stars, and letters faintly lit like moonlight |

Searching for a city is the signature moment. The old weather clears, the new name replaces the old one letter by letter, the temperature counts to its new value, and the new weather arrives. A newer search interrupts the sequence cleanly.

A "Preview other weather" menu in the bottom corner plays any of the seven scenes, day or night, over the current city, so every effect can be seen even when the local weather is dull.

## Technical highlights

- **Canvas over real HTML text.** The city and temperature are ordinary DOM text, so they stay selectable, translatable and readable by screen readers. Two canvases sit behind and in front of them, so particles can pass on both sides of the letters.
- **Text mask from DOM rects.** The engine measures each letter's box in the DOM, draws the same text into an offscreen canvas, and reads its alpha into a collision grid. Rain and snow test that grid, so they land on the real outline of each glyph, including counters and accents. The mask rebuilds when the font loads, the window resizes, or the text changes.
- **Framework-agnostic scene engine.** `src/scene/` knows nothing about React. React creates the engine, passes it parameters and destroys it. The animation loop never triggers a React re-render. The data flows in one direction: WeatherAPI data, then `SceneParams`, then the engine, then the layers (sky, clouds, rain, snow, fog, lightning, celestial), which draw and collide against the mask.
- **Levels, not switches.** Each layer reads an effect level, and levels ease toward the target for the current weather. A change of weather is a blend, not a cut.
- **Quality tiers.** Particle counts scale with viewport area and the tier. If frame time stays above 20 ms for about 2 seconds, the engine drops one tier. It never climbs back, so it cannot oscillate. The first 3 seconds are not judged, because load work alone used to cost a tier. Canvas pixel density is capped at 1.5, and the loop stops when the tab is hidden.
- **No scene libraries.** Canvas 2D only. Cloud and fog textures come from the browser's SVG `feTurbulence` filter, built in small slices during idle time.
- **Reduced motion.** With `prefers-reduced-motion: reduce`, the scene draws a still frame of the current condition. There are no lightning flashes, no letter lean and no counting numbers, and a city change is a quick cross-fade.
- **Contrast checked in tests.** Each scene, day and night, defines its own ink colour. Unit tests check contrast against the sky, and against the sky behind the thickest fog: at least 4.5:1 for normal text and 3:1 for the hero type.

### Measured results

These were measured on a dev build in headless Chromium, through `netlify dev` with real WeatherAPI data, at 4x CPU throttling, in a 375x812 phone viewport and a 1440x900 laptop viewport.

- Every one of the seven scenes, day and night, at heavy intensity, ran for 10 seconds at the top quality tier with no tier drops.
- After the 2-second ease-in, the lowest per-second frame rate was 75.5 fps. No second fell below 45 fps. Median frame rates were 106 to 165 fps. This headless Chromium does not cap at 60 Hz, so the numbers show headroom.
- Engine script time per frame had a median of 0.4 to 2.0 ms, and the worst 95th percentile was 3.9 ms.
- Lighthouse accessibility scored 100 on mobile and on desktop. axe-core found no violations in the wcag2a, wcag2aa and best-practice rule sets, at both viewport sizes.
- Search, the unit toggle, the preview menu and the way back to live weather all work with the keyboard alone, with a visible focus outline.
- Long names ("Llanfairpwllgwyngyll", "São Paulo", "Montréal") with `−12°` or `104°F` produced no horizontal overflow at 320, 375, 768 and 1440 px.

Not yet checked: a real phone. The checks above used CPU throttling, which does not model a low-end phone's GPU fill rate.

## Run it locally

You need Node.js and a [WeatherAPI](https://www.weatherapi.com/) key.

```sh
npm install
```

Create a `.env` file in the project root with two variables:

```
WEATHER_API_KEY=<your WeatherAPI key>
WEATHER_URL=<the WeatherAPI base URL, for example https://api.weatherapi.com/v1>
```

The key is only read by the Netlify Functions, so it never reaches the browser. Start the site and the functions together with the Netlify CLI (`npx` runs it without a global install; or install it once with `npm i -g netlify-cli` and run `netlify dev`):

```sh
npx netlify dev
```

Run the tests, the build and the linter:

```sh
npx vitest run
npm run build
npm run lint
```

`npm test` runs the same tests as `npx vitest run`.

### Development URL options

In development builds only (`npm run dev` or `netlify dev`), query parameters let you check a scene without waiting for the weather. Production builds ignore them.

- `?scene=rain` plays a scene over the loaded city. The names are `clear`, `partlyCloudy`, `cloudy`, `fog`, `rain`, `snow` and `storm`. Add `&night=1` for the night version.
- `&intensity=light|moderate|heavy`, `&wind=30` (km/h) and `&precip=none|rain|snow|mixed|pellets` adjust the scene further.
- `?debug=mask` paints the text mask over the letters in translucent magenta, so you can check it lines up. Add `&city=São Paulo&temp=−12°` to replace the hero text.
- `?debug=perf` logs quality tier drops and, once a second, the frame rate and engine script time.

## Project structure

```
src/
  scene/               Canvas engine, independent of React
    engine.ts            Two canvases, the loop, the mask, the layer list
    quality.ts           Particle budgets and the tier-drop monitor
    textMask.ts          Builds the collision grid from the hero letters
    palettes.ts          Sky and ink colours per scene, day and night
    conditions.ts        Maps WeatherAPI condition codes to the seven scenes
    levels.ts            Eases effect levels toward their targets
    layers/              Sky, clouds, rain, snow, fog, lightning, sun and stars
  components/          Hero type, search box, unit toggle, preview menu, scene mount
  hooks/               City-change transition, count-up, reduced motion, debounce
  features/details/    Hourly strip, three-day forecast, wind and rain charts
  app/                 Redux store, weather slice and selectors
  lib/                 Formatting, the transition sequencer, the details surface colour
  services/            Client calls to the Netlify Functions
netlify/functions/     fetchWeather (WeatherAPI proxy, IP lookup, CORS),
                       searchCities (city suggestions), shared HTTP helpers
netlify/tests/         Function tests (kept out of functions/, which Netlify deploys whole)
```

Built with React 19, TypeScript, Vite, Tailwind CSS 4, Redux Toolkit, ApexCharts for the details charts, and Netlify Functions. Tests use Vitest and Testing Library.

## Built with AI

I designed this redesign and directed the work with an AI coding assistant, Claude Code. I set the goals and the anti-goals, chose the approach (canvas over real text, no WebGL), approved the written design, and reviewed the results. The assistant wrote most of the code as a pair programmer, working one task at a time from a written plan, with each task reviewed before the next began. I made the calls on what to keep, change or cut.

## Credits

- Weather data from [WeatherAPI](https://www.weatherapi.com/).
- Fonts: [Bricolage Grotesque](https://fonts.google.com/specimen/Bricolage+Grotesque) for the hero type and [Archivo](https://fonts.google.com/specimen/Archivo) for the interface, both from Google Fonts.
