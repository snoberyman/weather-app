import { configureStore } from '@reduxjs/toolkit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import reducer, { clearPreview, loadWeather, setPreview, setUnits } from './weatherSlice';
import type { WeatherData } from '../types/weatherTypes';

const initial = reducer(undefined, { type: '@@init' });
const data = { location: { name: 'Vancouver' } } as WeatherData;

describe('weatherSlice', () => {
  it('pending sets loading, remembers the query and keeps existing data', () => {
    const ready = { ...initial, data, status: 'ready' as const };
    const next = reducer(ready, loadWeather.pending('id', 'Paris'));
    expect(next.status).toBe('loading');
    expect(next.data).toBe(data);
    expect(next.lastQuery).toBe('Paris');
  });

  it('fulfilled stores data and clears the error', () => {
    const failed = { ...initial, error: { message: 'x', retryable: true }, status: 'error' as const };
    const next = reducer(failed, loadWeather.fulfilled(data, 'id', 'Paris'));
    expect(next.status).toBe('ready');
    expect(next.error).toBeNull();
    expect(next.data).toBe(data);
  });

  it('rejected stores the payload as the error', () => {
    const payload = { message: 'No', retryable: false };
    const next = reducer(initial, loadWeather.rejected(null, 'id', 'zzz', payload));
    expect(next.status).toBe('error');
    expect(next.error).toEqual(payload);
  });

  it('sets units', () => {
    expect(reducer(initial, setUnits('imperial')).units).toBe('imperial');
  });

  it('sets and clears a preview', () => {
    const withPreview = reducer(initial, setPreview({ kind: 'snow', isDay: false }));
    expect(withPreview.preview).toEqual({ kind: 'snow', isDay: false });
    expect(reducer(withPreview, clearPreview()).preview).toBeNull();
  });
});

describe('loadWeather thunk', () => {
  // A real store exercises the thunk, service and reducer together.
  const failWith = async (fetchImpl: () => Promise<unknown>, query: string) => {
    vi.stubGlobal('fetch', fetchImpl);
    const store = configureStore({ reducer: { weather: reducer } });
    await store.dispatch(loadWeather(query));
    return store.getState().weather;
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stores a non-retryable error for a 400', async () => {
    const state = await failWith(
      async () => ({ ok: false, status: 400, json: async () => ({ error: 'x' }) }),
      'zzz',
    );
    expect(state.status).toBe('error');
    expect(state.error).toEqual({
      message: `We couldn't find "zzz". Check the spelling or try a nearby city.`,
      retryable: false,
    });
  });

  it('stores a retryable error for a network failure', async () => {
    const state = await failWith(async () => {
      throw new TypeError('Failed to fetch');
    }, 'Paris');
    expect(state.error?.retryable).toBe(true);
  });
});
