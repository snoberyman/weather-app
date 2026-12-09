import { describe, expect, it } from 'vitest';
import { sunProgress } from './sun';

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
