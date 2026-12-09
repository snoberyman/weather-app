// The hero: city name and temperature as display type, plus a supporting line.
// Each character is its own element so the scene can find every letter: the
// outer `.glyph` box is what the text mask measures (layout only, never
// transformed), and the inner `.glyph-inner` is what letter effects may move.
// Screen readers get the plain city and temperature, not the split letters.
import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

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
      <span className="glyph-inner">{ch}</span>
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
}

export default function HeroType({ city, temp, line, onLetters }: HeroTypeProps) {
  const root = useRef<HTMLElement>(null);
  const vw = useSyncExternalStore(subscribeResize, viewportWidth);
  const citySize = fitHeroFontSize(chars(city).length, vw);
  const tempSize = fitHeroFontSize(Math.max(chars(temp).length, 4), vw);

  // After layout, hand the scene the letter boxes so it can rebuild its mask.
  useLayoutEffect(() => {
    if (!root.current) return;
    onLetters(
      Array.from(root.current.querySelectorAll<HTMLElement>(".glyph")),
      Array.from(root.current.querySelectorAll<HTMLElement>(".hero-line")),
    );
  }, [city, temp, line, citySize, tempSize, onLetters]);

  // Once the hero is gone the scene must stop colliding with its old letters.
  useLayoutEffect(() => () => onLetters([], []), [onLetters]);

  // Words stay whole; a long multi-word name wraps at its spaces.
  const words = city.split(" ");
  return (
    <section
      ref={root}
      className="hero-type relative z-[1]"
      style={{ paddingInline: heroGutter(vw) }}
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
