// Runs the city-change transition as a list of steps (clear the weather, swap
// the letters, bring in the new weather) and lets a newer search take over.
//
// Cancellation happens at step boundaries: when run B starts, run A's signal
// aborts, and A stops before its next step instead of being torn down mid-step.
// A step is a single coherent change (one clear, one swap), so stopping between
// steps never leaves half a city on screen; B's first step simply begins from
// whatever A last showed. Long steps take the signal so their waits can end
// early and hand over sooner.

export type Step = (signal: AbortSignal) => Promise<void> | void;

export interface Sequencer {
  run(steps: Step[]): Promise<'done' | 'cancelled'>;
  cancel(): void;
}

export function createSequencer(): Sequencer {
  let current: AbortController | null = null;
  return {
    async run(steps) {
      current?.abort();
      const ctrl = new AbortController();
      current = ctrl;
      for (const step of steps) {
        if (ctrl.signal.aborted) return 'cancelled';
        await step(ctrl.signal);
      }
      if (ctrl.signal.aborted) return 'cancelled';
      current = null;
      return 'done';
    },
    cancel() {
      current?.abort();
      current = null;
    },
  };
}

// A pause inside a step that ends early if the run is superseded.
export function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done);
  });
}

// Timings of the city change, in ms. Clear, then swap; the temperature counts
// alongside the swap rather than after it, which keeps the whole change at
// about 1.2 s, inside the 1.5 s the design allows.
export const CLEAR_MS = 500;
export const SWAP_MS = 600;
export const LETTER_MS = 250; // one letter's drop or rise
export const COUNT_MS = 700;
export const CROSSFADE_MS = 200; // reduced motion: the whole change is one fade

// Gap between letters for short names: enough to read as a wave, but a
// four-letter name should not crawl just because the budget allows it.
const MAX_STEP_MS = 45;

// Start delay for each letter of a swap. The last letter must start early
// enough to finish its own animation inside the swap, so the delays share
// SWAP_MS - LETTER_MS (350 ms); a long name gets a tighter rhythm rather than
// a longer swap.
export function letterStagger(count: number): number[] {
  if (count <= 0) return [];
  const budget = SWAP_MS - LETTER_MS;
  const step = count > 1 ? Math.min(MAX_STEP_MS, budget / (count - 1)) : 0;
  return Array.from({ length: count }, (_, i) => Math.floor(i * step));
}
