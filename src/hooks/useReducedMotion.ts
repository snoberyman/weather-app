// Tracks the visitor's `prefers-reduced-motion` setting, live, so the scene can
// switch to a still frame the moment it is turned on.
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

// matchMedia is missing in some test environments; treat that as "no preference".
const media = () =>
  typeof window.matchMedia === "function" ? window.matchMedia(QUERY) : null;

function subscribe(cb: () => void) {
  const mq = media();
  mq?.addEventListener("change", cb);
  return () => mq?.removeEventListener("change", cb);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => media()?.matches ?? false);
}
