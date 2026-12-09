// Redux state for the app: the loaded weather, request status, display units
// and the temporary scene preview. Async loading lives here as a thunk so
// every component sees one consistent status/error pair.
import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { SceneKind } from '../scene/types';
import { WeatherError, errorMessageFor, fetchWeatherData, isNotFound } from '../services/weatherService';
import type { WeatherData } from '../types/weatherTypes';

export type Units = 'metric' | 'imperial';

export interface WeatherState {
  data: WeatherData | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: { message: string; retryable: boolean } | null;
  lastQuery: string | undefined; // kept so "Try again" can repeat the request
  latestRequestId: string | undefined; // only this request may commit its result
  units: Units;
  preview: { kind: SceneKind; isDay: boolean } | null; // scene shown instead of the real one
}

const initialState: WeatherState = {
  data: null,
  status: 'idle',
  error: null,
  lastQuery: undefined,
  latestRequestId: undefined,
  units: 'metric',
  preview: null,
};

const isStale = (state: WeatherState, requestId: string) =>
  state.latestRequestId !== undefined && state.latestRequestId !== requestId;

export const loadWeather = createAsyncThunk<
  WeatherData,
  string | undefined,
  { rejectValue: { message: string; retryable: boolean } }
>('weather/load', async (query, { rejectWithValue }) => {
  try {
    return await fetchWeatherData(query);
  } catch (err) {
    const error =
      err instanceof WeatherError ? err : new WeatherError('Unexpected error', null, query ?? '');
    // A not-found city fails the same way again; everything else may recover.
    return rejectWithValue({ message: errorMessageFor(error), retryable: !isNotFound(error) });
  }
});

const weatherSlice = createSlice({
  name: 'weather',
  initialState,
  reducers: {
    setUnits(state, action: PayloadAction<Units>) {
      state.units = action.payload;
    },
    setPreview(state, action: PayloadAction<{ kind: SceneKind; isDay: boolean }>) {
      state.preview = action.payload;
    },
    clearPreview(state) {
      state.preview = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadWeather.pending, (state, action) => {
        // Keep the old data on screen while the next city loads.
        state.status = 'loading';
        state.lastQuery = action.meta.arg;
        state.latestRequestId = action.meta.requestId;
      })
      // Latest wins: a slow earlier request (e.g. the IP-based first load)
      // must not overwrite, or error over, what the visitor searched for since.
      .addCase(loadWeather.fulfilled, (state, action) => {
        if (isStale(state, action.meta.requestId)) return;
        state.status = 'ready';
        state.data = action.payload;
        state.error = null;
      })
      .addCase(loadWeather.rejected, (state, action) => {
        if (isStale(state, action.meta.requestId)) return;
        state.status = 'error';
        state.error = action.payload ?? { message: 'Something went wrong.', retryable: true };
      });
  },
});

export const { setUnits, setPreview, clearPreview } = weatherSlice.actions;
export default weatherSlice.reducer;
