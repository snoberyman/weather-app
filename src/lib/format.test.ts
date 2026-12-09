import { describe, expect, it } from 'vitest';
import { cityName, formatTemp, formatWind } from './format';

describe('formatTemp', () => {
  it('uses a real minus sign (U+2212) for negatives', () => {
    expect(formatTemp(-12, 'metric')).toBe('−12°');
  });
  it('shows a dash when there is no value', () => {
    expect(formatTemp(null, 'metric')).toBe('—');
  });
  it('formats the value it is given for imperial', () => {
    expect(formatTemp(104, 'imperial')).toBe('104°');
  });
  it('rounds to whole degrees', () => {
    expect(formatTemp(8.6, 'metric')).toBe('9°');
  });
});

describe('formatWind', () => {
  it('reads km/h for metric', () => {
    expect(formatWind(12, 7, 'SW', 'metric')).toBe('12 km/h from the SW');
  });
  it('reads mph for imperial', () => {
    expect(formatWind(12, 7, 'SW', 'imperial')).toBe('7 mph from the SW');
  });
});

describe('cityName', () => {
  it('drops the numbered suffix WeatherAPI adds to some IP lookups', () => {
    expect(cityName("Mek'erka (1)")).toBe("Mek'erka");
  });
  it('leaves ordinary names alone', () => {
    expect(cityName('Paris')).toBe('Paris');
    expect(cityName('Region (East)')).toBe('Region (East)');
  });
});
