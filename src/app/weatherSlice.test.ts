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

  it('stores a retryable generic error for a 500 on first load', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 500, json: async () => ({ error: 'x' }) }));
    const store = configureStore({ reducer: { weather: reducer } });
    await store.dispatch(loadWeather(undefined));
    expect(store.getState().weather.error).toEqual({
      message: "Couldn't load the weather right now. Try again in a moment.",
      retryable: true,
    });
  });

  it('stores a retryable generic error for a 503 on a typed query', async () => {
    const state = await failWith(
      async () => ({ ok: false, status: 503, json: async () => ({ error: 'x' }) }),
      'Paris',
    );
    expect(state.error).toEqual({
      message: "Couldn't load the weather right now. Try again in a moment.",
      retryable: true,
    });
  });

  it('stores a retryable error for a network failure', async () => {
    const state = await failWith(async () => {
      throw new TypeError('Failed to fetch');
    }, 'Paris');
    expect(state.error?.retryable).toBe(true);
  });
});

describe('latest request wins', () => {
  const other = { location: { name: 'Oslo' } } as WeatherData;
  const start = (...ids: string[]) =>
    ids.reduce((st, id) => reducer(st, loadWeather.pending(id, id)), initial);

  it('ignores a slow earlier request that resolves after a newer one', () => {
    let st = start('first-load', 'oslo');
    st = reducer(st, loadWeather.fulfilled(other, 'oslo', 'oslo'));
    st = reducer(st, loadWeather.fulfilled(data, 'first-load', undefined));
    expect(st.data).toBe(other);
  });

  it('ignores a stale rejection after a newer success', () => {
    let st = start('first-load', 'oslo');
    st = reducer(st, loadWeather.fulfilled(other, 'oslo', 'oslo'));
    st = reducer(st, loadWeather.rejected(null, 'first-load', undefined, { message: 'x', retryable: true }));
    expect(st.error).toBeNull();
    expect(st.status).toBe('ready');
  });
});
