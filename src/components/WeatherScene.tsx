// Mounts the two scene canvases and the engine that draws on them. React's job
// ends at lifecycle and inputs: create the engine once, pass it new parameters
// and letters when they change, destroy it on unmount. The hero text sits
// between the canvases (z-index 1), so weather can pass behind and in front.
import { useEffect, useRef } from "react";
import { selectSceneParams } from "../app/selectors";
import { useAppSelector } from "../app/store";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { createSceneEngine, type Layer, type SceneEngine } from "../scene/engine";
import { createCelestialLayer } from "../scene/layers/celestial";
import { createCloudsLayer } from "../scene/layers/clouds";
import { createFogLayer } from "../scene/layers/fog";
import { createMaskDebugLayer } from "../scene/layers/maskDebug";
import { createSkyLayer } from "../scene/layers/sky";

// Development-only alignment overlay; production builds drop the check entirely.
const debugMask = () =>
  import.meta.env.DEV &&
  new URLSearchParams(window.location.search).get("debug") === "mask";

const canvasClass = "pointer-events-none fixed inset-0 h-full w-full";

interface WeatherSceneProps {
  letters: HTMLElement[];
  textBoxes: HTMLElement[];
}

export default function WeatherScene({ letters, textBoxes }: WeatherSceneProps) {
  const backRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<SceneEngine | null>(null);
  const params = useAppSelector(selectSceneParams);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!backRef.current || !frontRef.current) return;
    const debug = debugMask();
    // Draw order: sky, then sun and stars, then clouds over them, all on the
    // back canvas; fog draws on the front canvas, over the letters.
    const layers: Layer[] = [
      createSkyLayer(),
      createCelestialLayer(),
      createCloudsLayer(),
      createFogLayer(),
      ...(debug ? [createMaskDebugLayer()] : []),
    ];
    const engine = createSceneEngine(backRef.current, frontRef.current, {
      reducedMotion: false,
      layers,
      // A one-pixel grid makes the overlay a precise alignment check.
      maskScale: debug ? 1 : 2,
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    if (params) engineRef.current?.setParams(params);
  }, [params]);

  useEffect(() => {
    engineRef.current?.setLetters(letters, textBoxes);
  }, [letters, textBoxes]);

  return (
    <>
      <canvas ref={backRef} aria-hidden="true" className={`${canvasClass} z-0`} />
      <canvas ref={frontRef} aria-hidden="true" className={`${canvasClass} z-[2]`} />
    </>
  );
}
