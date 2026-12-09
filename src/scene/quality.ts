// Performance budget for the scene: how many particles to draw, at what pixel
// density, and when to give up some detail on a slow device.
//
// QualityMonitor keeps a rolling window of frame times. When the average over a
// full window stays above the threshold (20 ms, i.e. below ~50 fps) it drops one
// tier and starts a fresh window. It never climbs back up: a device that just
// recovered because it is drawing less would slow down again at the higher tier,
// and the scene would oscillate between tiers, which looks worse than staying
// slightly simpler for the rest of the visit.
//
// Because a drop is permanent, the first seconds after the loop starts are not
// judged at all. They measure page load (fonts, the first weather render, noise
// tiles building), not what the scene costs; on a 4x-throttled phone profile
// that one-off work alone used to cost a full tier for the whole visit.

export type Tier = 0 | 1 | 2; // 2 = full

interface Sample {
  at: number;
  ms: number;
}

export class QualityMonitor {
  tier: Tier = 2;
  private samples: Sample[] = [];
  private windowStart: number | null = null;
  private firstAt: number | null = null;
  private readonly thresholdMs: number;
  private readonly windowMs: number;
  private readonly warmupMs: number;

  constructor(thresholdMs = 20, windowMs = 2000, warmupMs = 3000) {
    this.thresholdMs = thresholdMs;
    this.windowMs = windowMs;
    this.warmupMs = warmupMs;
  }

  sample(frameMs: number, now: number): Tier {
    this.firstAt ??= now;
    if (now - this.firstAt < this.warmupMs) return this.tier;
    if (this.windowStart === null) this.windowStart = now - frameMs;
    this.samples.push({ at: now, ms: frameMs });
    while (this.samples.length && this.samples[0].at <= now - this.windowMs) this.samples.shift();

    // Judge only once the window is full, so one slow frame early on (or a
    // single spike at any time) is averaged against a full window of frames.
    if (now - this.windowStart < this.windowMs || this.tier === 0) return this.tier;
    const avg = this.samples.reduce((sum, s) => sum + s.ms, 0) / this.samples.length;
    if (avg > this.thresholdMs) {
      this.tier = (this.tier - 1) as Tier;
      this.samples = [];
      this.windowStart = now;
    }
    return this.tier;
  }
}

const TIER_SCALE = [0.35, 0.6, 1] as const;

// One particle per 1500 CSS px² at full quality keeps density the same on a
// phone and a wide monitor.
export function particleBudget(area: number, tier: Tier): number {
  return Math.round((area / 1500) * TIER_SCALE[tier]);
}

// Above 1.5x the extra pixels cost fill rate but soft particles look the same.
export function canvasDpr(deviceDpr: number): number {
  return Math.min(deviceDpr || 1, 1.5);
}
