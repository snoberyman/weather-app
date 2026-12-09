// Redux store plus typed hooks. Units are the only persisted state: they are
// read from localStorage on startup and written back whenever they change.
import { configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import weatherReducer, { Units } from './weatherSlice';

const UNITS_KEY = 'lw-units';

function readUnits(): Units {
  try {
    return localStorage.getItem(UNITS_KEY) === 'imperial' ? 'imperial' : 'metric';
  } catch {
    // Storage can throw in private mode or when blocked; metric is the default.
    return 'metric';
  }
}

export const store = configureStore({
  reducer: { weather: weatherReducer },
  preloadedState: {
    weather: { ...weatherReducer(undefined, { type: '@@init' }), units: readUnits() },
  },
});

let savedUnits = store.getState().weather.units;
store.subscribe(() => {
  const { units } = store.getState().weather;
  if (units === savedUnits) return;
  savedUnits = units;
  try {
    localStorage.setItem(UNITS_KEY, units);
  } catch {
    // Persisting is best-effort; the choice still applies for this session.
  }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

export default store;
