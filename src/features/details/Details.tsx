// Everything below the hero: the next 24 hours, the three-day forecast, and
// the wind and rain charts. It sits on the calm, solid surface (see
// src/lib/surface.ts) above both scene canvases, so weather never falls on it
// and its text keeps the contrast the tests check. The surface is tinted from
// the sky, so the section still changes with the weather, just quietly.
import { lazy, Suspense, useMemo } from 'react'
import { useAppSelector } from '../../app/store'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import type { Palette } from '../../scene/palettes'
import ChartBoundary from './ChartBoundary'
import { chartColours } from './chartTheme'
import HourlyStrip from './HourlyStrip'
import Section from './Section'
import ThreeDay from './ThreeDay'

// The charts live below the fold, and ApexCharts is most of the bundle, so
// they load in their own chunk instead of delaying the first screen. Each
// placeholder holds the chart's height so nothing jumps when it arrives, and
// a boundary leaves the slot empty if the chunk fails to load.
const WindChart = lazy(() => import('./WindChart'))
const RainChart = lazy(() => import('./RainChart'))
const chartSlot = (height: number) => <div style={{ height }} aria-hidden="true" />

interface DetailsProps {
  // The palette of the scene on screen; the charts need real colour values,
  // which CSS variables cannot give an SVG library.
  palette: Palette
}

export default function Details({ palette }: DetailsProps) {
  const data = useAppSelector((s) => s.weather.data)
  const units = useAppSelector((s) => s.weather.units)
  const reducedMotion = useReducedMotion()
  const colours = useMemo(() => chartColours(palette), [palette])

  // Nothing to show before the first load, and the charts are never handed
  // empty series.
  if (!data) return null
  const { forecast, location } = data
  const metric = units === 'metric'

  return (
    <div className="surface relative z-[3] border-t-2 border-[var(--ink)]">
      <div className="mx-auto grid max-w-6xl gap-14 px-5 py-12 sm:px-12 sm:py-16">
        <Section title="Next 24 hours">
          <HourlyStrip forecast={forecast} localtime={location.localtime} units={units} />
        </Section>
        <Section title="3-day forecast">
          <ThreeDay forecast={forecast} units={units} />
        </Section>
        <div className="grid gap-14 lg:grid-cols-2 lg:gap-12">
          <Section
            title="Wind"
            caption={`Hourly wind speed in ${metric ? 'km/h' : 'mph'}, today and the next two days.`}
          >
            <ChartBoundary>
              <Suspense fallback={chartSlot(300)}>
                <WindChart
                  forecast={forecast}
                  units={units}
                  colours={colours}
                  reducedMotion={reducedMotion}
                />
              </Suspense>
            </ChartBoundary>
          </Section>
          <Section
            title="Rain"
            caption={
              metric
                ? 'Rain per hour. Light is under 2.5 mm, moderate up to 7.6 mm, heavy above that.'
                : 'Rain per hour. Light is under 0.1 in, moderate up to 0.3 in, heavy above that.'
            }
          >
            <ChartBoundary>
              <Suspense fallback={chartSlot(260)}>
                <RainChart
                  forecast={forecast}
                  units={units}
                  colours={colours}
                  reducedMotion={reducedMotion}
                />
              </Suspense>
            </ChartBoundary>
          </Section>
        </div>
      </div>
    </div>
  )
}
