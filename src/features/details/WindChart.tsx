// Hourly wind speed for today and the next two days as one area chart: one
// line per day across the same 24 hours, so a windy afternoon stands out
// against its neighbours. The three days differ by dash as well as by shade,
// so they stay apart without relying on colour.
import { useMemo } from 'react'
import ApexCharts from 'react-apexcharts'
import type { ApexOptions } from 'apexcharts'
import type { Units } from '../../app/weatherSlice'
import { mix } from '../../scene/color'
import type { Forecast } from '../../types/weatherTypes'
import { HOUR_CATEGORIES, baseOptions, everyThirdHour, type ChartColours } from './chartTheme'
import { dayLabel } from './hours'

interface WindChartProps {
  forecast: Forecast
  units: Units
  colours: ChartColours
  reducedMotion: boolean
}

export default function WindChart({ forecast, units, colours: c, reducedMotion }: WindChartProps) {
  const unit = units === 'metric' ? 'km/h' : 'mph'

  const series = useMemo(
    () =>
      forecast.forecastday.map((d, i) => ({
        name: dayLabel(d.date, i),
        data: d.hour.map((h) => (units === 'metric' ? h.wind_kph : h.wind_mph) ?? 0),
      })),
    [forecast, units],
  )

  const options = useMemo<ApexOptions>(() => {
    const base = baseOptions(c, reducedMotion)
    return {
      ...base,
      chart: { ...base.chart, type: 'area' },
      colors: [c.ink, c.inkSoft, mix(c.surface, c.ink, 0.55)],
      stroke: { curve: 'smooth', width: [3, 2, 2], dashArray: [0, 6, 2] },
      fill: { type: 'solid', opacity: [0.16, 0.06, 0] },
      xaxis: {
        ...base.xaxis,
        categories: HOUR_CATEGORIES,
        labels: { rotate: 0, hideOverlappingLabels: true, formatter: everyThirdHour },
      },
      yaxis: {
        min: 0,
        forceNiceScale: true,
        labels: { formatter: (v: number) => `${Math.round(v)}` },
        title: { text: unit, style: { fontWeight: 400, color: c.inkSoft } },
      },
      tooltip: {
        ...base.tooltip,
        x: {
          formatter: (_v: number, o?: { dataPointIndex: number }) =>
            HOUR_CATEGORIES[o?.dataPointIndex ?? 0],
        },
        y: { formatter: (v: number) => `${Math.round(v)} ${unit}` },
      },
    }
  }, [c, reducedMotion, unit])

  return <ApexCharts type="area" options={options} series={series} height={300} width="100%" />
}
