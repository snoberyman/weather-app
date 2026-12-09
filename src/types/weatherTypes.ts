// Shape of the parts of WeatherAPI's forecast response the app reads.
export interface Condition {
  text: string;
  icon: string;
  code: number; // WeatherAPI condition code, mapped to a scene in src/scene/conditions.ts
}

export interface Current {
  temp_c: number | null;
  temp_f: number | null;
  feelslike_c: number;
  feelslike_f: number;
  humidity: number | null;
  is_day: 0 | 1;
  wind_kph: number;
  wind_mph: number;
  wind_degree: number;
  wind_dir: string; // 16-point compass abbreviation, e.g. "SW"
  condition: Condition;
}

export interface Location {
  name: string;
  country: string;
  region: string;
  localtime: string; // 'YYYY-MM-DD HH:mm' in the city's own time zone
  lon: number | null;
  lat: number | null;
}

export interface HourData {
  time: string;
  temp_c: number | null;
  temp_f: number | null;
  precip_mm: number | null;
  precip_in: number | null;
  wind_kph: number | null;
  wind_mph: number | null;
  condition: Condition;
}

export interface ForecastDay {
  date: string;
  day: {
    avgtemp_c: number;
    avgtemp_f: number;
    maxtemp_c: number;
    maxtemp_f: number;
    mintemp_c: number;
    mintemp_f: number;
    daily_chance_of_rain: number; // percent
    condition: { text: string; icon: string };
  };
  astro: { sunrise: string; sunset: string }; // 'hh:mm AM'
  hour: HourData[]; // 24 entries
}

export interface Forecast {
  forecastday: [ForecastDay, ForecastDay, ForecastDay];
}

export interface WeatherData {
  current: Current;
  location: Location;
  forecast: Forecast;
}
