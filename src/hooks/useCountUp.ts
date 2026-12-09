// The temperature counts to a new value instead of jumping to it: after a city
// change and when the °C/°F toggle flips. It moves in whole degrees, as the
// display does, and eases out so it settles on the number rather than hitting
// it. Under reduced motion it returns the target at once.
import { useEffect, useRef, useState } from "react";
import { COUNT_MS } from "../lib/sequencer";

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

export function useCountUp(target: number, ms = COUNT_MS, disabled = false): number {
  const [value, setValue] = useState(target);
  // The number last drawn, so a new target mid-count carries on from what the
  // visitor is looking at rather than restarting from the old target.
  const shown = useRef(target);

  useEffect(() => {
    if (disabled || shown.current === target) {
      shown.current = target;
      setValue(target);
      return;
    }
    const from = shown.current;
    const start = performance.now();
    let id = 0;
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / ms);
      const next = t >= 1 ? target : Math.round(from + (target - from) * easeOutCubic(t));
      shown.current = next;
      setValue(next);
      if (t < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [target, ms, disabled]);

  return disabled ? target : value;
}
