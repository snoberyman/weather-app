// The hero: city name and temperature as display type, plus a supporting line.
// Each character is its own element so the scene can find every letter: the
// outer `.glyph` box is what the text mask measures (layout only, never
// transformed), and the inner `.glyph-inner` is what letter effects may move.
// Screen readers get the plain city and temperature, not the split letters.
//
// The weather also acts on the letters through CSS (see index.css): wind lean,
// the sun's shadow, cloud shadows, the lightning edge light and moonlight.
// The scene engine publishes a frame of values about 60 times a second; this
// component turns each one into CSS custom properties written straight onto
// the DOM through refs. Going through React state instead would re-render the
// hero every frame for values only the stylesheet reads.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import { useReducedMotion } from "../hooks/useReducedMotion";
import {
  EDGE_LIGHT_ALPHA,
  EDGE_LIGHT_COLOR,
  letterLean,
  MOONLIGHT_ALPHA,
  MOONLIGHT_COLOR,
  SUN_SHADOW_ALPHA,
} from "../scene/letterEffects";
import { DEFAULT_SUN_PROGRESS, sunShadow } from "../scene/sun";
import type { FrameState } from "../scene/types";

const MAX_FONT_PX = 220;
// Average advance of a Bricolage Grotesque 800 character, in em. Sizing from
// the character count avoids measuring text before it is drawn.
const EM_PER_CHAR = 0.62;

function heroGutter(viewportWidth: number): number {
  return viewportWidth < 768 ? 20 : 48;
}

// Largest font size, in px, at which `textLength` characters fit on one line
// between the page gutters, capped so short names do not dwarf the page.
// Lives beside the component it sizes; losing fast refresh for this file is fine.
// eslint-disable-next-line react-refresh/only-export-components
export function fitHeroFontSize(textLength: number, viewportWidth: number): number {
  if (textLength <= 0) return MAX_FONT_PX;
  const usable = Math.max(0, viewportWidth - 2 * heroGutter(viewportWidth));
  return Math.min(MAX_FONT_PX, Math.floor(usable / (textLength * EM_PER_CHAR)));
}

// Characters as the reader sees them: NFC first so "é" typed as e + accent is
// one glyph, not a stray combining mark in its own box.
const chars = (text: string) => Array.from(text.normalize("NFC"));

function subscribeResize(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}
// innerWidth, not clientWidth: clientWidth shrinks when a scrollbar appears, and
// the scrollbar's presence depends on the hero's own size, so sizing from it
// can oscillate forever. The gutters leave room for a desktop scrollbar.
const viewportWidth = () => window.innerWidth;

function Glyphs({ text }: { text: string }) {
  return chars(text).map((ch, i) => (
    <span key={i} className="glyph" aria-hidden="true">
      {/* data-ch feeds the cloud-shadow overlay drawn over the letter in CSS. */}
      <span className="glyph-inner" data-ch={ch}>
        {ch}
      </span>
    </span>
  ));
}

interface HeroTypeProps {
  city: string;
  temp: string;
  line: string;
  // Glyph boxes for the text mask, plus other hero text (the supporting line)
  // that effects drawn over the type must keep readable.
  onLetters: (letters: HTMLElement[], textBoxes: HTMLElement[]) => void;
  // The scene engine's frame feed (SceneEngine.onFrame); without it the
  // letters simply stand still.
  onFrame?: (cb: (f: FrameState) => void) => () => void;
}

// Effect colours and strengths, set once on the hero root so the stylesheet
// and the contrast tests read the same numbers.
const EFFECT_CONSTANTS = {
  "--edge-color": EDGE_LIGHT_COLOR,
  "--edge-alpha": EDGE_LIGHT_ALPHA,
  "--moon-color": MOONLIGHT_COLOR,
  "--moon-alpha": MOONLIGHT_ALPHA,
  "--sun-shadow-alpha": SUN_SHADOW_ALPHA,
} as CSSProperties;

// Three decimals is finer than anything visible, and lets an unchanged value
// compare equal so it is not written again.
const num = (v: number) => String(Math.round(v * 1000) / 1000);

// One frame of the scene as the CSS custom properties the hero's stylesheet
// reads. Amounts come from the eased scene levels, so each effect fades with
// the weather rather than switching on and off.
function frameVars(f: FrameState): [string, string][] {
  const shadow = sunShadow(f.sunProgress ?? DEFAULT_SUN_PROGRESS);
  // Cloud shadows need daylight to be cast, and fog would hide them.
  const cloud = f.isDay ? Math.min(1, f.levels.clouds) * (1 - Math.min(1, f.levels.fog)) : 0;
  return [
    ["--shadow-x", `${num(shadow.x)}em`],
    ["--shadow-y", `${num(shadow.y)}em`],
    ["--shadow-blur", `${num(shadow.blur)}em`],
    ["--sun", num(Math.min(1, f.levels.sun))],
    ["--moon", num(Math.min(1, f.levels.stars))],
    ["--cloud", num(cloud)],
    ["--cloud-x", num(f.cloudShadowX)],
    ["--flash", num(f.flash)],
  ];
}

export default function HeroType({ city, temp, line, onLetters, onFrame }: HeroTypeProps) {
  const root = useRef<HTMLElement>(null);
  const inners = useRef<HTMLElement[]>([]);
  const reducedMotion = useReducedMotion();
  const still = useRef(reducedMotion);
  const vw = useSyncExternalStore(subscribeResize, viewportWidth);
  const citySize = fitHeroFontSize(chars(city).length, vw);
  const tempSize = fitHeroFontSize(Math.max(chars(temp).length, 4), vw);

  // After layout, hand the scene the letter boxes so it can rebuild its mask,
  // and keep the inner elements the frame loop tilts, found once here rather
  // than queried every frame.
  useLayoutEffect(() => {
    if (!root.current) return;
    onLetters(
      Array.from(root.current.querySelectorAll<HTMLElement>(".glyph")),
      Array.from(root.current.querySelectorAll<HTMLElement>(".hero-line")),
    );
    inners.current = Array.from(root.current.querySelectorAll<HTMLElement>(".glyph-inner"));
  }, [city, temp, line, citySize, tempSize, onLetters]);

  // The cloud-shadow bands are one gradient a viewport wide, but each letter
  // paints its own copy of it from its own left edge. Telling each letter how
  // far it sits from the viewport's left edge lets it shift its copy back, so
  // the copies line up into one sweep across the word. Measured when the
  // layout changes and again once the web font has replaced the fallback,
  // never per frame.
  useLayoutEffect(() => {
    const measure = () => {
      for (const inner of inners.current) {
        const box = inner.parentElement ?? inner;
        inner.style.setProperty("--gx", `${Math.round(box.getBoundingClientRect().left)}px`);
      }
    };
    measure();
    let live = true;
    document.fonts?.ready.then(() => live && measure());
    return () => {
      live = false;
    };
  }, [city, temp, line, citySize, tempSize, vw]);

  // Reduced motion stands every letter upright at once, even if the engine
  // has no further frame to send.
  useEffect(() => {
    still.current = reducedMotion;
    if (reducedMotion) for (const el of inners.current) el.style.setProperty("--lean", "0deg");
  }, [reducedMotion]);

  // Per-frame letter effects. Only `transform` on `.glyph-inner` and paint
  // properties change, never layout, so the text mask (built from the
  // `.glyph` boxes) and its ResizeObserver are untouched. Nothing here reads
  // layout either, so a frame never forces the browser to recalculate it.
  useEffect(() => {
    const el = root.current;
    if (!onFrame || !el) return;
    // Values are written only when they change, so a calm scene costs no
    // style writes at all.
    const written = new Map<string, string>();
    return onFrame((f) => {
      for (const [name, value] of frameVars(f)) {
        if (written.get(name) === value) continue;
        written.set(name, value);
        el.style.setProperty(name, value);
      }
      // Each letter gets its own index into the lean, so neighbours sway
      // out of step; the index runs on from the city into the temperature.
      inners.current.forEach((inner, i) => {
        const lean = `${num(still.current ? 0 : letterLean(f.gust, f.windKph, i, f.time))}deg`;
        if (inner.style.getPropertyValue("--lean") !== lean) inner.style.setProperty("--lean", lean);
      });
    });
  }, [onFrame]);

  // Once the hero is gone the scene must stop colliding with its old letters.
  useLayoutEffect(() => () => onLetters([], []), [onLetters]);

  // Words stay whole; a long multi-word name wraps at its spaces.
  const words = city.split(" ");
  return (
    <section
      ref={root}
      className="hero-type relative z-[1]"
      style={{ ...EFFECT_CONSTANTS, paddingInline: heroGutter(vw) }}
    >
      <h1 aria-label={city} className="hero-city" style={{ fontSize: citySize }}>
        {words.map((word, i) => (
          <span key={i}>
            {i > 0 && " "}
            <span className="whitespace-nowrap">
              <Glyphs text={word} />
            </span>
          </span>
        ))}
      </h1>
      <p className="hero-temp" style={{ fontSize: tempSize }}>
        <span className="sr-only">{temp}</span>
        <Glyphs text={temp} />
      </p>
      {line && <p className="hero-line">{line}</p>}
    </section>
  );
}
