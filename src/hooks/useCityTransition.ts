// Directs the city change, the site's signature moment. The store switches to
// the new city the instant its data arrives; this hook decides when the screen
// follows, so the change plays as one sequence:
//
//   1. the old weather clears (snow melts off, rain stops, fog lifts), 500 ms;
//   2. the old name drops away letter by letter as the new one rises in, 600 ms,
//      while the temperature counts to its new value (HeroType does both);
//   3. the new weather eases in over the new letters.
//
// It returns what to show: the hero, the scene parameters, and the accessible
// label. The label switches as soon as the sequence starts: a screen reader
// should hear "Lima" once, not a half-swapped name or the old city for another
// second while the letters animate.
//
// A newer search supersedes the running sequence at its next step boundary
// (see sequencer.ts), so picking several cities in quick succession ends on the
// last one without any in-between city's name or weather reaching the screen
// after it was replaced. Changes that keep the city (the unit toggle, a scene
// preview, a refresh) skip the sequence and apply in place; during a sequence
// the next step picks them up.
import { useEffect, useRef, useState } from "react";
import { CLEAR_MS, CROSSFADE_MS, SWAP_MS, createSequencer, wait } from "../lib/sequencer";
import type { SceneEngine } from "../scene/engine";
import type { SceneParams } from "../scene/types";

export interface TransitionHero {
  city: string;
  temp: string;
  tempValue: number | null;
  line: string;
}

export interface CityTransition<H extends TransitionHero> {
  hero: H | null;
  label: string;
  params: SceneParams | null;
}

export function useCityTransition<H extends TransitionHero>(
  engine: Pick<SceneEngine, "clearWeather"> | null,
  hero: H | null,
  params: SceneParams | null,
  reducedMotion: boolean,
): CityTransition<H> {
  const [shownHero, setShownHero] = useState(hero);
  const [shownParams, setShownParams] = useState(params);
  const [label, setLabel] = useState(hero?.city ?? "");
  const [sequencer] = useState(createSequencer);
  // The newest store values, read by a sequence's later steps so a unit
  // toggle or preview made mid-sequence is not lost.
  const latest = useRef({ hero, params });
  // The city on screen, or the one a running sequence is heading to.
  const city = useRef<string | null>(null);
  const running = useRef(false);

  useEffect(() => {
    latest.current = { hero, params };
    if (!hero) return;

    const applyNow = () => {
      setShownHero(hero);
      setShownParams(params);
      setLabel(hero.city);
    };
    // First city, or no scene yet to clear: nothing to transition from.
    if (city.current === null || !engine) {
      city.current = hero.city;
      applyNow();
      return;
    }
    if (hero.city === city.current) {
      if (!running.current) applyNow();
      return;
    }

    const next = hero.city;
    city.current = next;
    setLabel(next);
    running.current = true;
    // Steps read the latest values for their own city only: if they belong to
    // a newer city, a newer sequence owns the screen and this one is ending.
    const own = () => (latest.current.hero?.city === next ? latest.current : null);
    const showLetters = (ms: number) => (signal: AbortSignal) => {
      const now = own();
      if (now) setShownHero(now.hero);
      return wait(ms, signal);
    };
    const showWeather = () => {
      const now = own();
      if (!now) return;
      setShownHero(now.hero);
      setShownParams(now.params);
    };

    // Reduced motion: no clear and no letter wave, just a short cross-fade of
    // the name; the still scene redraws once with the new weather.
    const steps = reducedMotion
      ? [showLetters(CROSSFADE_MS), showWeather]
      : [() => engine.clearWeather(CLEAR_MS), showLetters(SWAP_MS), showWeather];
    void sequencer.run(steps).then((result) => {
      if (result === "done") running.current = false;
    });
  }, [hero, params, engine, reducedMotion, sequencer]);

  useEffect(() => () => sequencer.cancel(), [sequencer]);

  return { hero: shownHero, label, params: shownParams };
}
