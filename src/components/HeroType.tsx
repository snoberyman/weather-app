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
//
// When the city changes, the old name stays on screen as an aria-hidden ghost
// whose letters drop away one by one while the new letters rise into place,
// and the temperature counts to its new value. useCityTransition decides when
// the new city arrives here; this component plays the letters.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useCountUp } from "../hooks/useCountUp";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { formatTemp } from "../lib/format";
import { COUNT_MS, CROSSFADE_MS, LETTER_MS, SWAP_MS, letterStagger } from "../lib/sequencer";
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

// How a run of letters animates: `anim` is the class carrying the keyframes
// (none when the letters just stand), `delays` the stagger per letter and
// `from` where this run starts in it, since a name is split into words.
interface Motion {
  anim: string | null;
  delays: number[];
  from: number;
}
const STILL: Motion = { anim: null, delays: [], from: 0 };

const delayStyle = (m: Motion, i: number): CSSProperties | undefined =>
  m.anim ? { animationDelay: `${m.delays[m.from + i] ?? 0}ms` } : undefined;

function Glyphs({ text, motion = STILL }: { text: string; motion?: Motion }) {
  return chars(text).map((ch, i) => (
    <span key={i} className="glyph" aria-hidden="true">
      {/* data-ch feeds the cloud-shadow overlay drawn over the letter in CSS. */}
      <span
        className={motion.anim ? `glyph-inner ${motion.anim}` : "glyph-inner"}
        data-ch={ch}
        style={delayStyle(motion, i)}
      >
        {ch}
      </span>
    </span>
  ));
}

// The outgoing name's letters. Deliberately not `.glyph`: they are leaving,
// so the scene must not measure them or collide with them.
function GhostGlyphs({ text, motion }: { text: string; motion: Motion }) {
  return chars(text).map((ch, i) => (
    <span key={i} className={`ghost-glyph ${motion.anim ?? ""}`} style={delayStyle(motion, i)}>
      {ch}
    </span>
  ));
}

// Words stay whole; a long multi-word name wraps at its spaces. Letter indexes
// run on across words so the stagger travels along the whole name.
function CityWords({
  city,
  motion,
  render,
}: {
  city: string;
  motion: Motion;
  render: (word: string, motion: Motion) => ReactNode;
}) {
  let from = 0;
  return city.split(" ").map((word, i) => {
    const wordMotion = { ...motion, from };
    from += chars(word).length;
    return (
      <span key={i}>
        {i > 0 && " "}
        <span className="whitespace-nowrap">{render(word, wordMotion)}</span>
      </span>
    );
  });
}

interface HeroTypeProps {
  city: string;
  // The accessible name. It can run ahead of `city`: it switches the moment a
  // city change starts, while the visible letters are still on their way.
  label?: string;
  temp: string; // formatted target, what screen readers get
  // The temperature as a number, when known, so the visible digits can count
  // to it; without it the hero shows `temp` as it is.
  tempValue?: number | null;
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
  "--letter-ms": `${LETTER_MS}ms`,
  "--fade-ms": `${CROSSFADE_MS}ms`,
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

export default function HeroType({
  city,
  label,
  temp,
  tempValue = null,
  line,
  onLetters,
  onFrame,
}: HeroTypeProps) {
  const root = useRef<HTMLElement>(null);
  const inners = useRef<HTMLElement[]>([]);
  const reducedMotion = useReducedMotion();
  const still = useRef(reducedMotion);
  const vw = useSyncExternalStore(subscribeResize, viewportWidth);

  // The outgoing city, kept while its letters leave. Derived during render
  // (React's "adjust state when a prop changes" pattern) so the first frame
  // of the new city already has the ghost; an effect would flash one frame
  // of the new name with nothing leaving.
  const [prevCity, setPrevCity] = useState(city);
  const [ghost, setGhost] = useState<string | null>(null);
  if (city !== prevCity) {
    setPrevCity(city);
    setGhost(prevCity);
  }
  const swapMs = reducedMotion ? CROSSFADE_MS : SWAP_MS;
  useEffect(() => {
    if (ghost === null) return;
    const timer = setTimeout(() => setGhost(null), swapMs);
    return () => clearTimeout(timer);
  }, [ghost, swapMs]);

  const counted = useCountUp(tempValue ?? 0, COUNT_MS, reducedMotion || tempValue === null);
  const shownTemp = tempValue === null ? temp : formatTemp(counted);
  const counting = tempValue !== null && counted !== tempValue;

  const citySize = fitHeroFontSize(chars(city).length, vw);
  const tempSize = fitHeroFontSize(Math.max(chars(shownTemp).length, 4), vw);
  const ghostSize = ghost === null ? 0 : fitHeroFontSize(chars(ghost).length, vw);

  const letterCount = (name: string) => chars(name).filter((ch) => ch !== " ").length;
  const incoming: Motion =
    ghost === null
      ? STILL
      : {
          anim: reducedMotion ? "glyph-fade-in" : "glyph-in",
          delays: reducedMotion ? [] : letterStagger(letterCount(city)),
          from: 0,
        };
  const outgoing: Motion = {
    anim: reducedMotion ? "glyph-fade-out" : "glyph-out",
    delays: reducedMotion || ghost === null ? [] : letterStagger(letterCount(ghost)),
    from: 0,
  };

  // After layout, keep the inner elements the frame loop tilts (found once
  // here rather than queried every frame) and hand the scene the letter boxes
  // so it can rebuild its mask. Mid-swap the scene gets no letters: the old
  // ones are leaving and the new ones are not settled, and the weather is
  // cleared then anyway. The new mask is measured once the letters have
  // landed, so collisions line up with them. While the temperature counts,
  // the mask waits for the final number instead of rebuilding (and dropping
  // any settled snow) on every step.
  useLayoutEffect(() => {
    if (!root.current) return;
    inners.current = Array.from(root.current.querySelectorAll<HTMLElement>(".glyph-inner"));
    if (ghost !== null) {
      onLetters([], []);
      return;
    }
    if (counting) return;
    onLetters(
      Array.from(root.current.querySelectorAll<HTMLElement>(".glyph")),
      Array.from(root.current.querySelectorAll<HTMLElement>(".hero-line")),
    );
  }, [city, shownTemp, line, citySize, tempSize, onLetters, ghost, counting]);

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
  }, [city, shownTemp, line, citySize, tempSize, vw]);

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

  const gutter = heroGutter(vw);
  return (
    <section
      ref={root}
      className="hero-type relative z-[1]"
      style={{ ...EFFECT_CONSTANTS, paddingInline: gutter }}
    >
      {ghost !== null && (
        <div
          key={ghost}
          className="hero-ghost"
          aria-hidden="true"
          style={{ fontSize: ghostSize, insetInline: gutter }}
        >
          <CityWords
            city={ghost}
            motion={outgoing}
            render={(word, m) => <GhostGlyphs text={word} motion={m} />}
          />
        </div>
      )}
      {/* Keyed by city so the new name's letters are new elements: their
          entrance animation starts fresh, and the scene never mistakes the
          old letters' boxes for the new ones. */}
      <h1 key={city} aria-label={label ?? city} className="hero-city" style={{ fontSize: citySize }}>
        <CityWords
          city={city}
          motion={incoming}
          render={(word, m) => <Glyphs text={word} motion={m} />}
        />
      </h1>
      <p className="hero-temp" style={{ fontSize: tempSize }}>
        <span className="sr-only">{temp}</span>
        <Glyphs text={shownTemp} />
      </p>
      {line && <p className="hero-line">{line}</p>}
    </section>
  );
}
