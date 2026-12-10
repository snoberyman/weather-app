import { describe, it, expect } from 'vitest'
import { contrastRatio } from '../scene/color'
import { paletteFor } from '../scene/palettes'
import { SCENE_KINDS } from '../scene/types'
import { surfaceFor } from './surface'

// The surface behind the search box, its suggestions and error, the preview
// menu and the details section. Its text is ink (values, headings) and soft
// ink (placeholder, captions, axis labels), so both must read as body text.
describe('surfaceFor', () => {
  for (const kind of SCENE_KINDS) {
    for (const isDay of [true, false]) {
      const p = paletteFor(kind, isDay)
      const surface = surfaceFor(p)

      it(`keeps ink at 4.5:1 on the ${kind} ${isDay ? 'day' : 'night'} surface`, () => {
        expect(contrastRatio(p.ink, surface)).toBeGreaterThanOrEqual(4.5)
      })

      it(`keeps soft ink at 4.5:1 on the ${kind} ${isDay ? 'day' : 'night'} surface`, () => {
        expect(contrastRatio(p.inkSoft, surface)).toBeGreaterThanOrEqual(4.5)
      })
    }
  }
})
