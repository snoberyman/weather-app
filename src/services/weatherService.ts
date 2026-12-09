// Browser-side client for the Netlify functions. Everything that can go wrong
// is normalised into WeatherError so the UI never inspects raw fetch failures.
import type { WeatherData } from '../types/weatherTypes';

const FUNCTIONS_URL = import.meta.env.DEV
  ? 'http://localhost:8888/.netlify/functions/'
  : '/.netlify/functions/';

export interface CitySuggestion {
  id: number;
  name: string;
  region: string;
  country: string;
}

export class WeatherError extends Error {
  // HTTP status, or null when no response arrived (offline, DNS, CORS).
  status: number | null;
  query: string;

  constructor(message: string, status: number | null, query: string) {
    super(message);
    this.name = 'WeatherError';
    this.status = status;
    this.query = query;
  }
}

async function post(fn: string, body: object, query: string, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(FUNCTIONS_URL + fn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    // An abort is the caller's own doing, not a connectivity problem.
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new WeatherError('Network error', null, query);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new WeatherError(data?.error || 'Failed to fetch weather data', response.status, query);
  }
  return data;
}

// No query means first load: the function picks a city from the visitor's IP.
export async function fetchWeatherData(query?: string): Promise<WeatherData> {
  const body = query === undefined ? {} : { query };
  return (await post('fetchWeather', body, query ?? '')) as WeatherData;
}

interface SearchRow extends CitySuggestion {
  lat: number;
  lon: number;
  url: string;
}

export async function searchCities(query: string, signal?: AbortSignal): Promise<CitySuggestion[]> {
  const rows = (await post('searchCities', { query }, query, signal)) as SearchRow[];
  return rows.map(({ id, name, region, country }) => ({ id, name, region, country }));
}

// Only a 400 for a city the visitor actually typed means "check the spelling".
// An empty query (first load) or a 429/5xx is the service's problem, not theirs.
export function isNotFound(err: WeatherError): boolean {
  return err.status === 400 && err.query !== '';
}

export function errorMessageFor(err: WeatherError): string {
  if (err.status === null) {
    return "Couldn't reach the weather service. Check your connection and try again.";
  }
  if (!isNotFound(err)) {
    return "Couldn't load the weather right now. Try again in a moment.";
  }
  return `We couldn't find "${err.query}". Check the spelling or try a nearby city.`;
}
