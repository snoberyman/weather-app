// Netlify function: proxies WeatherAPI's forecast endpoint so the API key stays
// server-side. An empty query means "first load": the visitor's IP is used to
// pick a starting city, falling back to Vancouver when it cannot be located.
import { Handler } from '@netlify/functions';
import axios from 'axios';
import { FALLBACK_CITY, corsHeaders } from './_shared/http';

export function resolveQuery(query: unknown, ip: string | undefined): string {
  const typed = typeof query === 'string' ? query.trim() : '';
  return typed || ip || FALLBACK_CITY;
}

const forecast = (q: string) =>
  axios.get(`${process.env.WEATHER_URL}/forecast.json`, {
    params: { key: process.env.WEATHER_API_KEY, q, days: 3, aqi: 'no', alerts: 'no' },
  });

export const handler: Handler = async (event) => {
  const headers = corsHeaders(event.headers.origin);

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  try {
    const { query } = event.body ? JSON.parse(event.body) : { query: undefined };
    const typed = typeof query === 'string' && query.trim() !== '';
    const q = resolveQuery(query, event.headers['x-nf-client-connection-ip']);

    let response;
    try {
      response = await forecast(q);
    } catch (error) {
      // Only an IP-derived guess may be replaced silently; a city the visitor
      // typed must surface its own "not found" so they can fix the spelling.
      if (typed || q === FALLBACK_CITY || !axios.isAxiosError(error) || error.response?.status !== 400) {
        throw error;
      }
      response = await forecast(FALLBACK_CITY);
    }

    return { statusCode: 200, headers, body: JSON.stringify(response.data) };
  } catch (error) {
    let statusCode = 500;
    let message = 'An unexpected error occurred.';
    if (axios.isAxiosError(error)) {
      statusCode = error.response?.status || 500;
      message = error.response?.data?.error?.message || error.message;
    } else if (error instanceof Error) {
      message = error.message;
    }
    return { statusCode, headers, body: JSON.stringify({ error: message }) };
  }
};
