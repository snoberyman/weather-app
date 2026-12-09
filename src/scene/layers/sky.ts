// The sky: the scene's palette painted as a few hard-edged horizontal bands,
// the flat colour field everything else sits on. It also owns the page's ink
// colour, writing `--ink` and `--ink-soft` to the root element so the hero
// text changes colour in step with the sky behind it.
import { mix } from '../color';
import { createPaletteFade } from '../palettes';
import type { Layer } from '../engine';

// Relative band heights, top to bottom. Bands narrow toward the horizon, the
// way a screen-printed poster suggests depth without a smooth gradient.
const BANDS = [0.34, 0.2, 0.16, 0.13, 0.1, 0.07];

export function createSkyLayer(): Layer {
  const fade = createPaletteFade();
  let palette = fade.update(0, 'cloudy', true, true);
  let ink = '';
  let inkSoft = '';
  let skyTop = '';

  // Only touch the DOM when the colour actually changes: setting a custom
  // property on the root restyles the page, which is wasted work at 60 fps.
  function publishInk() {
    const root = document.documentElement.style;
    if (palette.ink !== ink) root.setProperty('--ink', (ink = palette.ink));
    if (palette.inkSoft !== inkSoft) root.setProperty('--ink-soft', (inkSoft = palette.inkSoft));
    // The top bar's field is tinted from the sky so its text keeps the contrast
    // the palette was tested for, whatever the scene behind it looks like.
    if (palette.skyTop !== skyTop) root.setProperty('--sky-top', (skyTop = palette.skyTop));
  }

  return {
    update(dt, c) {
      palette = fade.update(dt, c.params.kind, c.params.isDay, c.reducedMotion);
      publishInk();
    },
    draw(back, _front, { width, height }) {
      let y = 0;
      BANDS.forEach((share, i) => {
        const h = share * height;
        back.fillStyle = mix(palette.skyTop, palette.skyBottom, i / (BANDS.length - 1));
        // Round edges and overlap by a pixel so no seam shows between bands.
        back.fillRect(0, Math.floor(y), width, Math.ceil(h) + 1);
        y += h;
      });
    },
    clear() {
      const root = document.documentElement.style;
      root.removeProperty('--ink');
      root.removeProperty('--ink-soft');
    root.removeProperty('--sky-top');
    },
  };
}
