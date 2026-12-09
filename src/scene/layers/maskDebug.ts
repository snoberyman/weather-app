// Debug overlay for `?debug=mask`: paints the text mask in translucent magenta
// on the front canvas, so you can check that what particles collide with sits
// exactly on the letters you see.
import type { Layer } from '../engine';

export function createMaskDebugLayer(): Layer {
  return {
    update() {},
    draw(_back, front, { mask }) {
      if (!mask) return;
      const s = mask.scale;
      const cols = mask.width / s;
      const rows = mask.height / s;
      const { left, top } = mask;
      front.fillStyle = 'rgba(255, 0, 255, 0.4)';
      // One rectangle per horizontal run of solid cells keeps this to a few
      // hundred fills instead of one per cell.
      for (let cy = 0; cy < rows; cy++) {
        let runStart = -1;
        for (let cx = 0; cx <= cols; cx++) {
          // Sample cell centres so float error in the scroll offset cannot
          // land a lookup in the neighbouring cell.
          const solid = cx < cols && mask.isSolid(left + (cx + 0.5) * s, top + (cy + 0.5) * s);
          if (solid && runStart < 0) runStart = cx;
          if (!solid && runStart >= 0) {
            front.fillRect(left + runStart * s, top + cy * s, (cx - runStart) * s, s);
            runStart = -1;
          }
        }
      }
    },
  };
}
