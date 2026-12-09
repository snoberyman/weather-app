import { useCallback, useEffect, useRef, useState } from "react";

import { selectHero, selectSceneParams } from "./app/selectors";
import { useAppDispatch, useAppSelector } from "./app/store";
import { loadWeather, setPreview } from "./app/weatherSlice";
import { SCENE_KINDS, type SceneKind } from "./scene/types";
import HeroType from "./components/HeroType";
import TopBar from "./components/TopBar";
import PreviewMenu from "./components/PreviewMenu";
import WeatherScene from "./components/WeatherScene";
import type { SceneEngine } from "./scene/engine";
import { useCityTransition } from "./hooks/useCityTransition";
import { useReducedMotion } from "./hooks/useReducedMotion";

import Header from "./components/header/header";
import MainInput from "./features/mainInput/mainInput";
import MainOutpt from "./features/mainOutput/mainOutput";
import DayForecast from "./features/dayForecast/dayForecast";
import RainGraph from "./features/rainGraph/rainGraph";
import WindGraph from "./features/windGraph/windGraph";
import UnitSelector from "./components/unitSelector/UnitSelector";
import Footer from "./components/footer/footer";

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
  const storeHero = debugHero(useAppSelector(selectHero));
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
  const [fontLoaded, setFontLoaded] = useState(false); // state to check if font have loaded
  const [isCalled, setIsCalled] = useState<boolean>(false); // state to check if API has been called once
  const [unitSystem, setUnitSystem] = useState<string>("Metric"); // state to check if API has been called once

  useEffect(() => {
    async function loadAssets() {
      await document.fonts.ready; // Wait for all fonts to load
      setFontLoaded(true);
    }
    loadAssets();
  }, []);

  return (
    <>
      <TopBar />
      <PreviewMenu />
      <WeatherScene
        params={params}
        letters={heroEls.letters}
        textBoxes={heroEls.textBoxes}
        onEngine={setEngine}
      />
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
      {/* The old interface, kept above the scene canvases until the redesign replaces it. */}
      <div className="relative z-[3]">
        <UnitSelector isCalled={isCalled} setUnitSystem={setUnitSystem} />
        <Header fontLoaded={fontLoaded} />
        <div className="flex flex-col items-center justify-center h-full ">
          <MainInput
            fontLoaded={fontLoaded}
            isCalled={isCalled}
            setIsCalled={setIsCalled}
          />
          <MainOutpt unitSystem={unitSystem} isCalled={isCalled} />
          <WindGraph unitSystem={unitSystem} isCalled={isCalled} />
          <RainGraph unitSystem={unitSystem} isCalled={isCalled} />
          <DayForecast unitSystem={unitSystem} isCalled={isCalled} />
        </div>
        <Footer isCalled={isCalled} fontLoaded={fontLoaded} />
      </div>
    </>
  );
};

export default App;
