# Live Weather redesign: the weather happens to the words

Date: 2026-12-09
Status: approved 2026-12-09

## Intent

Live Weather is a portfolio piece. The people who open it are hiring managers and recruiters who received the owner's resume. They will give it about 30 seconds and probably try one city. The redesign has to show three things in that time:

1. The owner can build ambitious, smooth animation.
2. The owner understands motion and UX principles (restraint, readability, accessibility, feedback).
3. The owner works well with AI tools. This is only told in the README and project description, not shown as an in-app feature. A visible AI feature may come later and is out of scope here.

The current site is functional but plain: a search box, then boxed panels with charts, a map and a 3-day forecast.

## The idea

There is no weather card. The city name and the temperature are set as huge type, and the live weather acts on the letters as if they were physical objects. Snow settles on them, rain splashes off them, fog swallows their lower half, and wind makes them lean. The background scene (sky, clouds, rain, snow, stars, sun) is driven by the real weather data for the city.

This direction was chosen over two alternatives (an illustrated poster style, and a dark "weather instrument" with a round lens) because it is the least likely to be mistaken for the iPhone Weather app, and it puts the animation and the data in the same place.

Reference mockups (throwaway, not to be reused as code): `.superpowers/brainstorm/3131-1796843160/content/scene-lab.html` (scene effects) and `directions.html` (direction A shows snow settling on type).

## Goals

- A full-screen weather scene that matches the searched city's real current conditions, including day or night.
- The weather interacts with the hero type (the city name and temperature) for every condition (see the condition table).
- Searching for a city is the signature moment: the old weather clears, the new city's name takes over, and the new weather arrives.
- The site opens on the visitor's own city's live weather with no browser permission prompt.
- A visitor can preview every condition even when their city's weather is dull.
- Smooth on a mid-range phone and laptop: target 60 fps, never sustained below 45 fps. Checked in Chrome DevTools with 4× CPU throttling at a phone viewport and at a 1440 px laptop viewport, plus a pass on a real phone (iOS Safari or Android Chrome, whichever the owner has).
- Accessible: real HTML text for all content, keyboard-operable search and controls, WCAG AA contrast for all text over every scene, and reduced motion respected.

## Non-goals

- No visible AI feature in this round.
- No new data sources beyond WeatherAPI.
- No user accounts, saved cities or settings persistence beyond the unit choice.
- No WebGL in this round (see Approaches).

## Anti-goals (failure even if it technically works)

- It looks like the iPhone Weather app: frosted-glass cards, a thin huge numeral in a card, photoreal sky gradients as the main visual.
- Effects make the text hard to read, even briefly (fog included).
- Stutter or jank on a phone, or a hot laptop fan.
- Motion that has nothing to do with the weather or the user's action (generic fade-and-slide-up on every section, hover bounce on everything).
- Lightning flashes that could trigger photosensitive reactions.

## Constraints

- Keep the existing stack: React 19, Vite 6, TypeScript, Tailwind CSS 4, Redux Toolkit, Netlify Functions, WeatherAPI.
- No new runtime libraries for the scene. Canvas 2D only.
- The WeatherAPI key stays server-side in Netlify Functions.
- WeatherAPI free tier: `forecast.json` (3 days), `search.json` for city suggestions. `forecast.json` already returns `current.condition.code`, `current.is_day`, `current.wind_kph`, `current.wind_degree`, `current.feelslike_c/f` and `forecastday[].astro` (sunrise and sunset). The app does not read these yet.

## Approaches considered

1. **Canvas 2D over real HTML text (chosen).** The city and temperature are real DOM text. A canvas covering the viewport builds a pixel mask of the same letters and runs the particle effects against it. No new libraries, fully explainable in an interview, and already proven by the snow mockup. Risk: the canvas mask must line up exactly with the DOM text at every size, so the mask is rebuilt from measured DOM positions whenever layout changes.
2. **WebGL via PixiJS or raw shaders.** More headroom for particles and nicer refraction. Rejected for now: heavier, harder to explain line by line, and not needed for the target effects. Kept as an upgrade path if heavy rain cannot hold frame rate on phones.
3. **Physics engine (Matter.js).** Realistic collisions for free. Rejected: overkill for snow settling and wind lean, and costly on phones.

## Design

### Page structure

```
┌──────────────────────────────────────────────────────────┐
│ [ Search a city…          ]              °C / °F         │  top bar, always visible
│                                                          │
│   Vancouver                                              │  hero type: the weather
│   9°                                                     │  acts on these letters
│   Light rain, feels like 7°. Wind 12 km/h from the SW    │  supporting line (normal size)
│                                                          │
│                              Preview other weather ▾     │  bottom corner
├──────────────────────────────────────────────────────────┤
│ Next 24 hours · 3-day forecast · wind · rain             │  details, scroll down
└──────────────────────────────────────────────────────────┘
```

- **Hero (first screen):** the city name and temperature as display type, left-aligned. A supporting line gives the condition, feels-like temperature and wind. The scene fills the viewport behind and around them.
- **Details (below, on scroll):** the existing data (hourly temperatures, 3-day forecast, wind chart, rain chart), restyled in the new type system. These sections sit on a calmer surface so the data reads clearly. The scene may continue faintly behind them but does not interact with them.
- **The Google Maps embed is removed** (confirmed by the owner). It clashes with the new look and adds nothing to the portfolio story. Also drop the `frame-src` Content-Security-Policy entry for Google Maps in `index.html`.

### Type and visual system

- Display face: Bricolage Grotesque, heavy weights (700 to 800) for the hero, so letters have flat tops wide enough to hold snow and catch rain. UI and body face: Archivo. Both are free Google Fonts. Remove Nanum Gothic.
- Hero type is near-white on darker skies and near-black on bright skies (snow, fog, bright sun). Each scene defines its own ink colour so contrast stays at least 4.5:1 for normal text and 3:1 for the hero type.
- Each scene defines its own sky palette. Skies are stylised colour fields, not photoreal gradients.
- Exact colour values, type scale and spacing are left to the builder, within the rules above and the anti-goals.

### Scene engine

A framework-agnostic TypeScript module in `src/scene/`, separate from React. React only creates it, feeds it parameters and destroys it. The animation loop never triggers React re-renders.

Responsibilities:

- One full-viewport canvas behind the hero text (sky, clouds, far particles) and one in front of it (near particles, settled snow, splashes, drips), so effects can pass both behind and in front of the letters.
- A text mask built from the hero DOM elements: measure their position and computed font, draw the same text into an offscreen canvas, and read its alpha into a collision grid. Rebuild on font load, resize, text change and unit change.
- Inputs: condition kind, intensity (light, moderate, heavy), wind speed and direction, day or night, local time, sunrise and sunset.
- Smooth transitions between parameter sets: levels ease toward targets rather than switching.
- Quality tiers: particle counts scale with viewport area and device pixel ratio (DPR capped at 1.5). If frame time stays above 20 ms for about 2 seconds, drop a tier.
- Pause when the tab is hidden.

### Mapping WeatherAPI conditions to scenes

Use `current.condition.code` and `current.is_day`. Group the codes:

| Scene | Codes (WeatherAPI) | Intensity |
|---|---|---|
| Clear / sunny | 1000 | — |
| Partly cloudy | 1003 | — |
| Cloudy / overcast | 1006, 1009 | — |
| Fog / mist | 1030, 1135, 1147 | — |
| Drizzle / light rain | 1063, 1150, 1153, 1180, 1183, 1240 | light |
| Rain | 1186, 1189, 1243 | moderate |
| Heavy rain | 1192, 1195, 1246 | heavy |
| Freezing rain / sleet | 1069, 1072, 1168, 1171, 1198, 1201, 1204, 1207, 1249, 1252 | treated as rain with some flakes |
| Snow | 1066, 1210, 1213, 1216, 1219, 1255 | light / moderate |
| Heavy snow / blizzard | 1114, 1117, 1222, 1225, 1258 | heavy |
| Ice pellets | 1237, 1261, 1264 | treated as light snow, faster fall |
| Thunder | 1087, 1273, 1276, 1279, 1282 | storm, with rain or snow as the code implies |

Any unknown code falls back to cloudy.

Every scene has a night version: a darker sky palette with its own ink colour and contrast check. The effects stay the same. Clear and partly cloudy nights also show stars, and the sun shadow is replaced by faint moonlight. The preview menu has a day/night switch so both can be seen. (Builder's call, made during review.)

### What each condition does to the words

| Condition | Scene | Effect on the hero type |
|---|---|---|
| Snow | Falling flakes, each swaying on its own wave | Flakes settle on letter tops and pile up. Piles slowly melt and reset so they never bury the text |
| Rain | Slanted drops at three depths | Drops splash off letter tops; occasional beads run down letter sides |
| Heavy rain | More, longer drops; low spray streaks in wind | As rain, more often |
| Thunder | Rain plus branching lightning | A strike briefly edge-lights the letters. At most one flash sequence every 4 seconds |
| Fog | Layered mist near the ground, drifting | Mist drifts in front of the lower part of the letters (front canvas), with its opacity capped so the hero type still meets 3:1 contrast where the mist is thickest. Check contrast against the mist, not just the sky |
| Wind (any scene) | Speeds clouds, slants rain and snow | Letters lean and spring back individually in gusts, a few degrees at most |
| Clear day | Sun glow placed by local time | The letters cast a long shadow that moves slowly with the sun's position |
| Cloudy | Drifting cloud layers | Soft cloud shadows sweep across the type |
| Clear night | Stars | Letters faintly lit, like moonlight |

### Search and first load

1. **Open on the visitor's city.** `fetchWeather` accepts an empty query. In that case it reads the visitor's IP from the Netlify request (`x-nf-client-connection-ip`) and queries WeatherAPI with it. If that fails, it falls back to Vancouver. No browser geolocation prompt. The footer says, in one line, that the starting city is estimated from the visitor's connection and nothing is stored.
2. **Search box, always visible, with suggestions.** A new Netlify function, `searchCities`, wraps WeatherAPI `search.json`. Suggestions appear after 2 characters, debounced about 250 ms, as an accessible combobox (arrow keys, Enter, Escape, screen-reader announcements). Picking a suggestion queries by its coordinates or id to avoid ambiguous names.
3. **City change is the signature transition.** The old weather clears (snow melts off, rain stops, fog lifts) in about 0.5 s. The new city name replaces the old one letter by letter, the temperature counts to the new value, and the new weather arrives. The whole sequence is under 1.5 s and a new search interrupts it cleanly.
4. **"Preview other weather" control.** A small menu that lets a visitor play any scene over the current city. It is clearly labelled as a preview, shows which scene is playing, and has a way back to live weather. Real data in the supporting line and details stays real.
5. **Clear errors.** For example: "We couldn't find 'Vancuver'. Check the spelling or try a nearby city." Network errors say what failed and offer a retry. While loading, the current scene stays put and the search box shows progress. The loading GIF is removed.

### Units

Metric and imperial stay, as a visible °C / °F toggle in the top bar, not a hover menu. The temperature animates between values on toggle. The choice is remembered in `localStorage`.

### Reduced motion

When `prefers-reduced-motion: reduce` is set, the scene renders a still frame of the current condition: the colours and composition still tell the weather. No lightning flashes, no letter lean, no counting numbers. City changes cross-fade quickly instead of the full sequence.

### Data and state changes

- Extend the types and Redux slice to keep `condition.code`, `is_day`, `wind_kph`, `wind_mph`, `wind_degree`, `wind_dir`, `feelslike_c/f` and `astro.sunrise/sunset`.
- Move the unit system into Redux (it is currently `App` state passed down as props).
- Replace the `isCalled` prop threading with a loading/status field in Redux.

### Bug fixes folded in

- The "Temp @ 07 PM" box reads hour 15 (3 PM). It should read hour 19.
- The production origin in `fetchWeather`'s CORS allow-list has a trailing slash, so it never matches the browser's `Origin` header. Remove it.

### README

Rewrite the README to describe the new design, the scene engine and how it works, the accessibility and performance choices, and that the project was designed and built with an AI coding assistant.

## Left to the builder

- Exact colour palettes per scene, type scale and spacing, within the contrast rules and anti-goals.
- How details sections are laid out and restyled, and whether ApexCharts stays (restyled) or is replaced by lighter hand-built charts.
- Particle counts, speeds and quality-tier thresholds, within the performance goals.
- File layout inside `src/scene/`.
- Adding Vitest for unit tests of the pure parts (condition mapping, mask building, easing, quality tiers).

## Release

No deadline. Everything is built on the `feat/living-type-redesign` branch, and the live site switches over only when the whole redesign is finished, so visitors never see a half-done version. Order the work so the riskiest part (the text mask lining up with the DOM text, and frame rate on phones) is proven first.
