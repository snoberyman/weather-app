// The scene engine: owns the two full-viewport canvases, the animation loop and
// the text mask, and runs a list of layers (sky, rain, snow…) over them. It knows
// nothing about React; WeatherScene creates it, feeds it parameters and destroys
// it, and the loop never causes a React render.
//
// Two canvases sit on either side of the hero text in z-order, so a layer can
// draw a raindrop behind the letters and its splash in front of them.
import { easeLevels, targetLevels, ZERO_LEVELS } from './levels';
import { driftDirection, driftSpeed } from './noise';
import { canvasDpr, particleBudget, QualityMonitor } from './quality';
import { buildTextMask, type TextMask } from './textMask';
import type { FrameState, Levels, SceneParams } from './types';

export interface LayerContext {
  width: number; // CSS px
  height: number;
  time: number; // seconds since start
  params: SceneParams;
  levels: Levels;
  mask: TextMask | null;
  budget: number; // particles this layer may use
  reducedMotion: boolean;
}

export interface Layer {
  update(dt: number, c: LayerContext): void;
  draw(back: CanvasRenderingContext2D, front: CanvasRenderingContext2D, c: LayerContext): void;
  clear?(): void;
  // Resolves when assets the layer prepares asynchronously (noise textures)
  // are ready, so a still frame drawn before then can be redrawn.
  ready?: Promise<void>;
}

export interface SceneEngine {
  setParams(p: SceneParams): void;
  // Glyphs to build the mask from, and other hero text (the supporting line)
  // that particles ignore but effects drawn over the text must keep readable.
  setLetters(letters: HTMLElement[], textBoxes?: HTMLElement[]): void;
  refreshMask(): void;
  clearWeather(ms?: number): Promise<void>;
  setReducedMotion(on: boolean): void;
  // A lightning strike: the published flash jumps to 1 and decays from there.
  strike(): void;
  onFrame(cb: (f: FrameState) => void): () => void;
  destroy(): void;
}

export interface EngineOptions {
  reducedMotion: boolean;
  layers: Layer[];
  maskScale?: number; // CSS px per mask cell; 1 gives a pixel-exact debug view
  // Development aid (`?debug=perf`): logs tier drops and, once a second, the
  // frame rate and how long our own per-frame work took.
  debugPerf?: boolean;
}

// Collects one second of frames for the `?debug=perf` log. Script time is
// measured around the engine's frame only, so it shows what the scene costs
// apart from the browser's own compositing and painting.
export function createPerfLog(log: (msg: string) => void = console.log) {
  let start: number | null = null;
  let frames = 0;
  let script: number[] = [];
  const pct = (sorted: number[], p: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
  return {
    frame(now: number, scriptMs: number, tier: number) {
      // Frames are counted as intervals, so the first one only starts the clock.
      if (start === null) {
        start = now;
        return;
      }
      frames++;
      script.push(scriptMs);
      const elapsed = now - start;
      if (elapsed < 1000) return;
      const sorted = script.sort((a, b) => a - b);
      log(
        `[perf] fps=${((frames * 1000) / elapsed).toFixed(1)} ` +
          `script p50=${pct(sorted, 0.5).toFixed(2)}ms p95=${pct(sorted, 0.95).toFixed(2)}ms tier=${tier}`,
      );
      start = now;
      frames = 0;
      script = [];
    },
    tierDrop(from: number, to: number) {
      log(`[perf] tier drop ${from} -> ${to}`);
    },
  };
}

// Placeholder scene until real data arrives; levels stay at zero until then,
// so nothing is drawn from it.
const NEUTRAL: SceneParams = {
  kind: 'cloudy',
  intensity: 'moderate',
  precip: 'none',
  isDay: true,
  windKph: 0,
  windDegree: 0,
  sunProgress: null,
};

// Longest step a layer is asked to simulate; after a stall (debugger, slow
// frame) particles jump at most this far instead of teleporting.
const MAX_DT = 0.1;

// Seconds for a lightning flash to fade from full to nothing.
export const FLASH_SECONDS = 0.3;

// Linear fall-off; DOM effects shape it further (the overlay squares it so the
// flash snaps bright and dies quickly).
export function decayFlash(flash: number, dt: number): number {
  return Math.max(0, flash - dt / FLASH_SECONDS);
}

const lerpLevels = (a: Levels, b: Levels, t: number): Levels => {
  const out = { ...a };
  for (const k of Object.keys(a) as (keyof Levels)[]) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
};

// Two incommensurate sines: a gust signal that never visibly repeats, without
// the cost or nondeterminism of a noise function.
const gustAt = (t: number) => 0.6 * Math.sin(t * 0.7) + 0.4 * Math.sin(t * 1.9 + 1.3);

export function createSceneEngine(
  back: HTMLCanvasElement,
  front: HTMLCanvasElement,
  opts: EngineOptions,
): SceneEngine {
  const backCtx = back.getContext('2d');
  const frontCtx = front.getContext('2d');
  const layers = opts.layers;
  const maskScale = opts.maskScale ?? 2;
  const quality = new QualityMonitor();
  const perf = opts.debugPerf ? createPerfLog() : null;
  const listeners = new Set<(f: FrameState) => void>();

  let reducedMotion = opts.reducedMotion;
  let params = NEUTRAL;
  let levels: Levels = ZERO_LEVELS;
  let target: Levels = ZERO_LEVELS;
  let letters: HTMLElement[] = [];
  let textEls: HTMLElement[] = [];
  let mask: TextMask | null = null;
  // `maskDirty` forces a rebuild (new letters, the web font arriving);
  // `layoutMoved` only asks for one if the layout really changed, see
  // layoutKey(). `maskKey` is the layout the current mask was built from.
  let maskDirty = true;
  let layoutMoved = false;
  let maskKey = '';
  let width = 0;
  let height = 0;
  let time = 0;
  let flash = 0;
  let rafId: number | null = null;
  let lastNow: number | null = null;
  let destroyed = false;
  let clearing: {
    from: Levels;
    elapsed: number;
    duration: number;
    resolve: () => void;
  } | null = null;

  // Sized to the layout viewport (clientWidth/Height), not window.innerWidth:
  // fixed `inset: 0` canvases exclude a classic scrollbar, and a bitmap sized
  // with it would be stretched slightly, pulling the mask off the letters.
  function resize() {
    layoutMoved = true;
    const w = document.documentElement.clientWidth || window.innerWidth;
    const h = document.documentElement.clientHeight || window.innerHeight;
    const dpr = canvasDpr(window.devicePixelRatio);
    if (w === width && h === height && back.width === Math.round(w * dpr)) return;
    width = w;
    height = h;
    for (const [canvas, ctx] of [
      [back, backCtx],
      [front, frontCtx],
    ] as const) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      // Layers draw in CSS pixels; the transform maps them to device pixels.
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  // Ends a clear in progress and resolves its promise. Levels stay where they
  // are: a clear cut short by new weather or another clear hands over from
  // what is on screen, so the next scene eases in without a visible jump.
  // Only callers that know no frame will draw the rest (hidden tab, still
  // frame) jump to zero themselves.
  function finishClearing() {
    if (!clearing) return;
    const { resolve } = clearing;
    clearing = null;
    resolve();
  }

  // The canvas size and every measured box, in document coordinates so that
  // scrolling leaves it unchanged. The ResizeObserver also fires for things
  // that move no letter (the page growing taller below the hero, a mobile
  // address bar sliding away), and each needless rebuild would hand the
  // layers a new mask; comparing keys keeps those resizes free.
  function layoutKey() {
    const sx = window.scrollX;
    const sy = window.scrollY;
    const parts = [`${width}x${height}`];
    for (const el of [...letters, ...textEls]) {
      const r = el.getBoundingClientRect();
      parts.push(`${el.textContent}@${r.left + sx},${r.top + sy},${r.width},${r.height}`);
    }
    return parts.join('|');
  }

  const isClear = (l: Levels) => Object.values(l).every((v) => v === 0);

  // One step of the scene: advance levels, rebuild the mask if needed, then let
  // every layer update and draw. Called by the loop, or once per change when
  // motion is reduced.
  function frame(dt: number) {
    time += dt;

    if (clearing) {
      clearing.elapsed += dt * 1000;
      const t = Math.min(1, clearing.elapsed / clearing.duration);
      levels = lerpLevels(clearing.from, ZERO_LEVELS, t);
      if (t >= 1) {
        levels = ZERO_LEVELS;
        finishClearing();
      }
    } else {
      levels = easeLevels(levels, target, dt);
    }

    // Rebuilt here, at most once per frame, rather than in every resize event:
    // layout is settled by now and bursts of events cost one build. Scrolling
    // never rebuilds; the mask is in document coordinates and only needs the
    // current offset.
    if (maskDirty || layoutMoved) {
      const key = layoutKey();
      if (maskDirty || key !== maskKey) {
        mask = letters.length ? buildTextMask(letters, maskScale, textEls) : null;
        maskKey = key;
      }
      maskDirty = false;
      layoutMoved = false;
    }
    mask?.setScroll(window.scrollX, window.scrollY);

    // Decayed before the layers run, so a strike during this frame publishes
    // a full flash.
    flash = decayFlash(flash, dt);

    const c: LayerContext = {
      width,
      height,
      time,
      params,
      levels,
      mask,
      budget: particleBudget(width * height, quality.tier),
      reducedMotion,
    };
    for (const layer of layers) layer.update(dt, c);
    if (backCtx && frontCtx) {
      backCtx.clearRect(0, 0, width, height);
      frontCtx.clearRect(0, 0, width, height);
      for (const layer of layers) layer.draw(backCtx, frontCtx, c);
    }

    // The cloud shadow sweeps at the nearest cloud layer's drift speed and in
    // its direction, wrapping once per viewport width.
    const direction = driftDirection(params.windDegree);
    const sweep = (time * driftSpeed(params.windKph) * direction) / Math.max(width, 1);
    const state: FrameState = {
      time,
      gust: reducedMotion ? 0 : gustAt(time),
      windKph: params.windKph * direction,
      flash: reducedMotion ? 0 : flash,
      sunProgress: params.sunProgress,
      cloudShadowX: sweep - Math.floor(sweep),
      isDay: params.isDay,
      levels,
    };
    for (const cb of listeners) cb(state);
  }

  // Frame time is the gap between animation frames, which is what the viewer
  // sees as smoothness; it also covers work the browser does outside our code.
  function tick(now: number) {
    rafId = null;
    if (destroyed || reducedMotion || document.hidden) return;
    const frameMs = lastNow === null ? 16.7 : now - lastNow;
    lastNow = now;
    const tierBefore = quality.tier;
    quality.sample(frameMs, now);
    if (perf) {
      if (quality.tier !== tierBefore) perf.tierDrop(tierBefore, quality.tier);
      const t0 = performance.now();
      frame(Math.min(frameMs / 1000, MAX_DT));
      perf.frame(now, performance.now() - t0, quality.tier);
    } else {
      frame(Math.min(frameMs / 1000, MAX_DT));
    }
    rafId = requestAnimationFrame(tick);
  }

  function start() {
    if (rafId !== null || destroyed || reducedMotion || document.hidden) return;
    lastNow = null;
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
  }

  // Reduced motion: no loop. Jump straight to the target and draw one still
  // frame whenever something changes.
  function renderStill() {
    if (!reducedMotion || destroyed) return;
    finishClearing();
    levels = target;
    frame(0);
  }

  function changed() {
    if (reducedMotion) renderStill();
  }

  const onResize = () => {
    resize();
    changed();
  };
  // The canvases are fixed to the viewport while the letters scroll with the
  // page; the next frame picks up the new offset. Reduced motion has no loop,
  // so it redraws its still frame here.
  const onScroll = () => changed();
  // A hidden tab gets no frames, so a clear would never finish and the city
  // change waiting on it would stall until the visitor came back. Nobody is
  // watching, so the clear completes at once.
  const onVisibility = () => {
    if (!document.hidden) return start();
    stop();
    if (clearing) {
      levels = ZERO_LEVELS;
      finishClearing();
    }
  };
  const onFontsLoaded = () => engine.refreshMask();

  // ResizeObserver reports size, not position, so besides the letters (which
  // change size when the web font arrives) it watches every element around
  // them. A letter can move without changing size, e.g. when a scrollbar
  // appears or a centred parent changes width; some ancestor always resizes
  // when that happens. Observing an element also reports it once right away.
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onResize);
  function observeLetters() {
    if (!observer) return;
    observer.disconnect();
    const watched = new Set<Element>([document.documentElement]);
    for (const el of [...letters, ...textEls]) {
      for (let node: Element | null = el; node && !watched.has(node); node = node.parentElement) {
        watched.add(node);
      }
    }
    for (const el of watched) observer.observe(el);
  }
  observeLetters();

  window.addEventListener('resize', onResize);
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  // Glyph boxes change size when the web font replaces the fallback.
  document.fonts?.ready.then(() => !destroyed && onFontsLoaded());
  document.fonts?.addEventListener('loadingdone', onFontsLoaded);

  const engine: SceneEngine = {
    setParams(p) {
      params = p;
      target = targetLevels(p);
      // New weather interrupts a clear in progress and eases in from there.
      finishClearing();
      changed();
    },
    setLetters(next, boxes = []) {
      letters = next;
      textEls = boxes;
      observeLetters();
      engine.refreshMask();
    },
    refreshMask() {
      maskDirty = true;
      changed();
    },
    clearWeather(ms = 500) {
      finishClearing();
      target = ZERO_LEVELS;
      if (isClear(levels)) return Promise.resolve();
      // No loop to animate it (reduced motion, hidden tab): jump to clear.
      if (reducedMotion || rafId === null || document.hidden) {
        levels = ZERO_LEVELS;
        changed();
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        clearing = { from: levels, elapsed: 0, duration: Math.max(1, ms), resolve };
      });
    },
    setReducedMotion(on) {
      reducedMotion = on;
      if (on) {
        stop();
        renderStill();
      } else {
        start();
      }
    },
    strike() {
      if (!reducedMotion) flash = 1;
    },
    onFrame(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    destroy() {
      destroyed = true;
      stop();
      finishClearing();
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
      document.fonts?.removeEventListener('loadingdone', onFontsLoaded);
      for (const layer of layers) layer.clear?.();
      listeners.clear();
    },
  };

  // Without a loop (reduced motion) nothing would redraw once late assets
  // arrive, so the still frame is repainted as each layer becomes ready.
  for (const layer of layers) layer.ready?.then(() => !destroyed && changed());

  resize();
  if (reducedMotion) renderStill();
  else start();
  return engine;
}
