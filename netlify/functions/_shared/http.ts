// Shared HTTP helpers for the Netlify functions: the CORS allow-list and the
// last-resort city, so every function answers browsers the same way.

// Origins are compared exactly as browsers send them, so no trailing slash
// (the old list had one for production, which meant production never matched).
export const ALLOWED_ORIGINS: string[] = [
  'http://localhost:5173',
  'http://localhost:8888',
  'https://live-weather-api-calls.netlify.app',
];

// Used when the visitor typed nothing and their IP cannot be located
// (local dev reports 127.0.0.1, VPNs and missing headers are common).
export const FALLBACK_CITY = 'Vancouver';

export function corsHeaders(origin: string | undefined): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin && ALLOWED_ORIGINS.includes(origin) ? origin : '',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}
