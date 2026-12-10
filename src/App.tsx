// The page: the scene canvases fixed behind everything, the top bar, a first
// screen holding the hero type and the preview menu, then the details and
// footer on a calm surface further down. App wires the store to the scene and
// the hero, and runs the city-change sequence between them.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { selectHero, selectSceneParams } from "./app/selectors";
import { useAppDispatch, useAppSelector } from "./app/store";
import { loadWeather, setPreview } from "./app/weatherSlice";
import { paletteFor } from "./scene/palettes";
import { SCENE_KINDS, type SceneKind } from "./scene/types";
import HeroType from "./components/HeroType";
import TopBar from "./components/TopBar";
import PreviewMenu from "./components/PreviewMenu";
import WeatherScene from "./components/WeatherScene";
import Footer from "./components/Footer";
import Details from "./features/details/Details";
import type { SceneEngine } from "./scene/engine";
import { useCityTransition } from "./hooks/useCityTransition";
import { useReducedMotion } from "./hooks/useReducedMotion";

type Hero = { city: string; temp: string; tempValue: number | null; line: string };

// Development aid for checking mask alignment without searching:
// `?debug=mask&city=São Paulo&temp=−12°` replaces the hero text (shown as
// given, without counting).
function debugHero(hero: Hero | null): Hero | null {
  if (!import.meta.env.DEV) return hero;
  const q = new URLSearchParams(window.location.search);
  if (q.get("debug") !== "mask" || (!q.has("city") && !q.has("temp"))) return hero;
  return {
    city: q.get("city") ?? hero?.city ?? "",
    temp: q.get("temp") ?? hero?.temp ?? "",
    tempValue: q.has("temp") ? null : (hero?.tempValue ?? null),
    line: hero?.line ?? "",
  };
}

// Development aid for checking scenes without waiting for the weather:
// `?scene=rain&night=1` previews that scene over whatever city is loaded.
function useDevScenePreview() {
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const q = new URLSearchParams(window.location.search);
    const kind = q.get("scene");
    if (!kind || !SCENE_KINDS.includes(kind as SceneKind)) return;
    dispatch(setPreview({ kind: kind as SceneKind, isDay: q.get("night") !== "1" }));
  }, [dispatch]);
}

// First visit: no query, so the function picks a city from the visitor's IP.
function useFirstLoad() {
  const dispatch = useAppDispatch();
  // StrictMode runs effects twice in development; the ref keeps it to one request.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    dispatch(loadWeather());
  }, [dispatch]);
}

const App = () => {
  useDevScenePreview();
  useFirstLoad();
  const selectedHero = useAppSelector(selectHero);
  // Memoised: a fresh debug hero each render re-ran the transition, which
  // re-rendered the hero and reported new letters, which rendered App again:
  // an endless update loop under `?debug=mask&city=…`.
  const storeHero = useMemo(() => debugHero(selectedHero), [selectedHero]);
  const storeParams = useAppSelector(selectSceneParams);
  const [heroEls, setHeroEls] = useState<{ letters: HTMLElement[]; textBoxes: HTMLElement[] }>({
    letters: [],
    textBoxes: [],
  });
  const onLetters = useCallback(
    (letters: HTMLElement[], textBoxes: HTMLElement[]) => setHeroEls({ letters, textBoxes }),
    [],
  );
  // The scene engine, once WeatherScene has made it; the hero reads its frames.
  const [engine, setEngine] = useState<SceneEngine | null>(null);
  // What the hero and scene show lags the store during a city change, so the
  // old weather can clear and the letters swap before the new weather lands.
  const { hero, label, params } = useCityTransition(
    engine,
    storeHero,
    storeParams,
    useReducedMotion(),
  );
  // The details' charts follow the scene on screen, preview included.
  const palette = useMemo(
    () => paletteFor(params?.kind ?? "cloudy", params?.isDay ?? true),
    [params?.kind, params?.isDay],
  );

  return (
    <>
      <WeatherScene
        params={params}
        letters={heroEls.letters}
        textBoxes={heroEls.textBoxes}
        onEngine={setEngine}
      />
      <TopBar />
      <main>
        {/* The first screen. Its top padding clears the fixed top bar at every
            width and its bottom padding keeps the preview button off the
            supporting line. No z-index here: the hero must stay in the root
            stacking order, between the two scene canvases. */}
        <div className="relative flex min-h-svh flex-col justify-center pt-24 pb-24 sm:pt-28">
          {hero && (
            <HeroType
              city={hero.city}
              label={label}
              temp={hero.temp}
              tempValue={hero.tempValue}
              line={hero.line}
              onLetters={onLetters}
              onFrame={engine?.onFrame}
            />
          )}
          <PreviewMenu />
        </div>
        <Details palette={palette} />
      </main>
      <Footer />
    </>
  );
};

export default App;
