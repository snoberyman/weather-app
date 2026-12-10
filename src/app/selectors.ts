// Derived values the scene and hero read from the store. Selectors hold the
// "what should we show" logic (preview override, unit choice) so components
// stay presentational.
import { createSelector } from "@reduxjs/toolkit";
import { cityName, formatTemp, formatWind } from "../lib/format";
import { mapCondition } from "../scene/conditions";
import { sunProgress } from "../scene/sun";
import type { SceneCondition, SceneKind, SceneParams } from "../scene/types";
import type { RootState } from "./store";

// A preview names only a kind, so pick a representative intensity and
// precipitation for it.
const PREVIEW_CONDITIONS: Record<SceneKind, SceneCondition> = {
  clear: mapCondition(1000),
  partlyCloudy: mapCondition(1003),
  cloudy: mapCondition(1009),
  fog: mapCondition(1135),
  rain: mapCondition(1183), // light rain
  storm: mapCondition(1276), // storm with rain
  snow: mapCondition(1219), // moderate snow
};

// Memoised on its inputs: a fresh object per call would re-render every
// subscriber and trigger react-redux's unstable-selector warning.
export const selectSceneParams: (s: RootState) => SceneParams | null =
  createSelector(
    [(s: RootState) => s.weather.data, (s: RootState) => s.weather.preview],
    (data, preview): SceneParams | null => {
      if (!data) return null;
      const { current, location, forecast } = data;
      const wind = {
        windKph: current.wind_kph,
        windDegree: current.wind_degree,
      };

      if (preview) {
        // The sun position belongs to the real clock, so a previewed scene has none.
        return {
          ...PREVIEW_CONDITIONS[preview.kind],
          isDay: preview.isDay,
          ...wind,
          sunProgress: null,
        };
      }

      const { sunrise, sunset } = forecast.forecastday[0].astro;
      return {
        ...mapCondition(current.condition.code),
        isDay: current.is_day === 1,
        ...wind,
        sunProgress: sunProgress(location.localtime, sunrise, sunset),
      };
    },
  );

// The hero's text: the city, the temperature and the supporting line.
export interface HeroText {
  city: string;
  temp: string;
  // The same temperature as a whole number in the chosen unit, which the
  // hero counts from and to when the city or the unit changes.
  tempValue: number | null;
  line: string;
}

export const selectHero: (s: RootState) => HeroText | null = createSelector(
  [(s: RootState) => s.weather.data, (s: RootState) => s.weather.units],
  (data, units) => {
    if (!data) return null;
    const { current, location } = data;
    const metric = units === "metric";
    const feels = formatTemp(metric ? current.feelslike_c : current.feelslike_f);
    const wind = formatWind(
      current.wind_kph,
      current.wind_mph,
      current.wind_dir,
      units,
    );
    const value = metric ? current.temp_c : current.temp_f;
    return {
      city: cityName(location.name),
      temp: formatTemp(value),
      tempValue: value === null ? null : Math.round(value),
      line: `${current.condition.text}, feels like ${feels}. Wind ${wind}`,
    };
  },
);
