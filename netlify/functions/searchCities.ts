// Netlify function: city autocomplete. Proxies WeatherAPI's search endpoint so
// the key stays server-side; the client later loads a pick via `id:<id>`.
import { Handler } from '@netlify/functions';
import axios from 'axios';
import { corsHeaders } from './_shared/http';

export const handler: Handler = async (event) => {
  const headers = corsHeaders(event.headers.origin);

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  try {
    const { query } = event.body ? JSON.parse(event.body) : { query: '' };
    const q = typeof query === 'string' ? query.trim() : '';

    // Single letters match half the planet; wait for two before spending a request.
    if (q.length < 2) {
      return { statusCode: 200, headers, body: '[]' };
    }

    const response = await axios.get(`${process.env.WEATHER_URL}/search.json`, {
      params: { key: process.env.WEATHER_API_KEY, q },
    });
    return { statusCode: 200, headers, body: JSON.stringify(response.data) };
  } catch (error) {
    const statusCode = axios.isAxiosError(error) ? error.response?.status || 500 : 500;
    return { statusCode, headers, body: JSON.stringify({ error: 'City search failed.' }) };
  }
};
