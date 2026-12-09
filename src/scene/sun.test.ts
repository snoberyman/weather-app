import { describe, expect, it } from 'vitest';
import { sunProgress, sunShadow } from './sun';

const rise = '06:00 AM';
const set = '06:00 PM';

describe('sunProgress', () => {
  it('is 0.5 at solar noon of a symmetric day', () => {
    expect(sunProgress('2026-12-09 12:00', rise, set)).toBe(0.5);
  });
  it('is 0 at sunrise', () => {
    expect(sunProgress('2026-12-09 06:00', rise, set)).toBe(0);
  });
  it('is null before sunrise', () => {
    expect(sunProgress('2026-12-09 05:59', rise, set)).toBeNull();
  });
  it('is null after sunset', () => {
    expect(sunProgress('2026-12-09 18:30', rise, set)).toBeNull();
  });
  it('is null when astro data cannot be parsed', () => {
    expect(sunProgress('2026-12-09 12:00', 'No sunrise', 'No sunset')).toBeNull();
  });
});

describe('sunShadow', () => {
  it('falls long and to the right at sunrise', () => {
    expect(sunShadow(0).x).toBeGreaterThan(0);
  });
  it('falls long and to the left at sunset', () => {
    expect(sunShadow(1).x).toBeLessThan(0);
  });
  it('is shortest at noon', () => {
    expect(Math.abs(sunShadow(0.5).x)).toBeLessThan(Math.abs(sunShadow(0).x));
    expect(sunShadow(0.5).blur).toBeLessThan(sunShadow(0).blur);
  });
  it('always falls downward, away from a sun above the horizon', () => {
    for (const p of [0, 0.25, 0.5, 0.75, 1]) expect(sunShadow(p).y).toBeGreaterThan(0);
  });
  it('mirrors around noon', () => {
    expect(sunShadow(0.2).x).toBeCloseTo(-sunShadow(0.8).x);
  });
});
