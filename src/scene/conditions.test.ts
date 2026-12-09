import { describe, it, expect } from 'vitest'
import { mapCondition } from './conditions'

describe('mapCondition', () => {
  it.each([[1000]])('%i is clear with no precipitation', (code) => {
    expect(mapCondition(code)).toMatchObject({ kind: 'clear', precip: 'none' })
  })

  it('maps 1003 to partlyCloudy', () => {
    expect(mapCondition(1003).kind).toBe('partlyCloudy')
  })

  it.each([[1006], [1009]])('%i is cloudy', (code) => {
    expect(mapCondition(code).kind).toBe('cloudy')
  })

  it.each([[1030], [1135], [1147]])('%i is fog', (code) => {
    expect(mapCondition(code).kind).toBe('fog')
  })

  it.each([[1063], [1150], [1153], [1180], [1183], [1240]])('%i is light rain', (code) => {
    expect(mapCondition(code)).toEqual({ kind: 'rain', intensity: 'light', precip: 'rain' })
  })

  it.each([[1186], [1189], [1243]])('%i is moderate rain', (code) => {
    expect(mapCondition(code)).toEqual({ kind: 'rain', intensity: 'moderate', precip: 'rain' })
  })

  it.each([[1192], [1195], [1246]])('%i is heavy rain', (code) => {
    expect(mapCondition(code)).toEqual({ kind: 'rain', intensity: 'heavy', precip: 'rain' })
  })

  it.each([[1069], [1072], [1168], [1171], [1198], [1201], [1204], [1207], [1249], [1252]])(
    '%i is rain with mixed precipitation',
    (code) => {
      expect(mapCondition(code)).toMatchObject({ kind: 'rain', precip: 'mixed' })
    },
  )

  it.each([[1066], [1210], [1213], [1255]])('%i is light snow', (code) => {
    expect(mapCondition(code)).toEqual({ kind: 'snow', intensity: 'light', precip: 'snow' })
  })

  it.each([[1216], [1219]])('%i is moderate snow', (code) => {
    expect(mapCondition(code)).toEqual({ kind: 'snow', intensity: 'moderate', precip: 'snow' })
  })

  it.each([[1114], [1117], [1222], [1225], [1258]])('%i is heavy snow', (code) => {
    expect(mapCondition(code)).toEqual({ kind: 'snow', intensity: 'heavy', precip: 'snow' })
  })

  it.each([[1237], [1261], [1264]])('%i is light snow with pellets', (code) => {
    expect(mapCondition(code)).toEqual({ kind: 'snow', intensity: 'light', precip: 'pellets' })
  })

  it('1087 is a storm with no precipitation', () => {
    expect(mapCondition(1087)).toMatchObject({ kind: 'storm', precip: 'none' })
  })

  it.each([[1273], [1276]])('%i is a storm with rain', (code) => {
    expect(mapCondition(code)).toMatchObject({ kind: 'storm', precip: 'rain' })
  })

  it.each([[1279], [1282]])('%i is a storm with snow', (code) => {
    expect(mapCondition(code)).toMatchObject({ kind: 'storm', precip: 'snow' })
  })

  it('falls back to cloudy for unknown codes instead of throwing', () => {
    expect(mapCondition(9999)).toEqual({ kind: 'cloudy', intensity: 'moderate', precip: 'none' })
  })
})
