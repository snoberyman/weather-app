// Mounts the two scene canvases and the engine that draws on them. React's job
// ends at lifecycle and inputs: create the engine once, pass it new parameters
// and letters when they change, destroy it on unmount. The hero text sits
// between the canvases (z-index 1), so weather can pass behind and in front.
// A white overlay above both flashes the page when lightning strikes; the
// hero's own letter effects subscribe to the same engine through `onEngine`.
//
// The scene parameters come in as a prop rather than straight from the store:
// on a city change, useCityTransition holds the old weather until the old
// letters are gone and only then passes the new parameters down.
import { useEffect, useRef } from "react";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { createSceneEngine, type Layer, type SceneEngine } from "../scene/engine";
import { createCelestialLayer } from "../scene/layers/celestial";
import { createCloudsLayer } from "../scene/layers/clouds";
import { createFogLayer } from "../scene/layers/fog";
import { createLightningLayer } from "../scene/layers/lightning";
import { createMaskDebugLayer } from "../scene/layers/maskDebug";
import { createRainLayer } from "../scene/layers/rain";
import { createSkyLayer } from "../scene/layers/sky";
import { createSnowLayer } from "../scene/layers/snow";
import { FLASH_OVERLAY_OPACITY } from "../scene/letterEffects";
import type { Intensity, Precip, SceneParams } from "../scene/types";

// Development-only alignment overlay; production builds drop the check entirely.
const debugFlag = (name: string) =>
  import.meta.env.DEV && new URLSearchParams(window.location.search).get("debug") === name;
const debugMask = () => debugFlag("mask");

// Development aid for scenes a preview cannot reach on its own:
// `?scene=rain&intensity=heavy&wind=30` (also `precip=pellets|mixed`).
const INTENSITIES: readonly string[] = ["light", "moderate", "heavy"];
const PRECIPS: readonly string[] = ["none", "rain", "snow", "mixed", "pellets"];
function devParams(p: SceneParams): SceneParams {
  if (!import.meta.env.DEV) return p;
  const q = new URLSearchParams(window.location.search);
  const intensity = q.get("intensity") ?? "";
  const precip = q.get("precip") ?? "";
  const wind = Number(q.get("wind"));
  return {
    ...p,
    ...(INTENSITIES.includes(intensity) && { intensity: intensity as Intensity }),
    ...(PRECIPS.includes(precip) && { precip: precip as Precip }),
    ...(q.has("wind") && Number.isFinite(wind) && { windKph: wind }),
  };
}

const canvasClass = "pointer-events-none fixed inset-0 h-full w-full";

interface WeatherSceneProps {
  params: SceneParams | null;
  letters: HTMLElement[];
  textBoxes: HTMLElement[];
  // Hands the engine out once it exists (and null once it is gone), so the
  // hero can subscribe to its frames for the letter effects.
  onEngine?: (engine: SceneEngine | null) => void;
}

export default function WeatherScene({ params, letters, textBoxes, onEngine }: WeatherSceneProps) {
  const backRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SceneEngine | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!backRef.current || !frontRef.current) return;
    const debug = debugMask();
    // Draw order: sky, then sun and stars, then clouds and lightning over them,
    // all on the back canvas. Rain and snow split by depth across both
    // canvases; fog draws on the front canvas, over the letters and the rain.
    const layers: Layer[] = [
      createSkyLayer(),
      createCelestialLayer(),
      createCloudsLayer(),
      createLightningLayer(() => engineRef.current?.strike()),
      createRainLayer(),
      createSnowLayer(),
      createFogLayer(),
      ...(debug ? [createMaskDebugLayer()] : []),
    ];
    const engine = createSceneEngine(backRef.current, frontRef.current, {
      reducedMotion: false,
      layers,
      // A one-pixel grid makes the overlay a precise alignment check.
      maskScale: debug ? 1 : 2,
      debugPerf: debugFlag("perf"),
    });
    engineRef.current = engine;
    onEngine?.(engine);

    // The engine publishes the flash every frame; the style is written only
    // when it changes, so a calm sky costs no DOM writes. Under reduced
    // motion the engine keeps the flash at 0.
    let shown = 0;
    const offFrame = engine.onFrame(({ flash }) => {
      const opacity = flash * flash * FLASH_OVERLAY_OPACITY;
      if (opacity === shown || !flashRef.current) return;
      shown = opacity;
      flashRef.current.style.opacity = String(opacity);
    });
    return () => {
      offFrame();
      onEngine?.(null);
      engine.destroy();
      engineRef.current = null;
    };
  }, [onEngine]);

  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    if (params) engineRef.current?.setParams(devParams(params));
  }, [params]);

  useEffect(() => {
    engineRef.current?.setLetters(letters, textBoxes);
  }, [letters, textBoxes]);

  return (
    <>
      <canvas ref={backRef} aria-hidden="true" className={`${canvasClass} z-0`} />
      <canvas ref={frontRef} aria-hidden="true" className={`${canvasClass} z-[2]`} />
      <div
        ref={flashRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[2] bg-white opacity-0"
      />
    </>
  );
}
