// A pixel grid of where the hero letters are, in viewport coordinates. Rain and
// snow test against it to splash on and settle along the real outline of each
// glyph, including accents and counters, which bounding boxes would miss.
//
// The grid is built by redrawing the letters into an offscreen canvas and reading
// back its alpha. One cell covers `scale` × `scale` CSS pixels; a coarser grid is
// cheaper to rebuild and plenty for particles a few pixels wide.

export interface TextMask {
  readonly width: number; // CSS px covered by the grid
  readonly height: number;
  readonly scale: number; // CSS px per cell
  isSolid(x: number, y: number): boolean;
  markSolid(x: number, y: number, r: number): void; // e.g. settled snow that later flakes land on
  reset(): void; // back to the letters alone
  topEdgeAt(x: number, fromY: number): number | null; // first solid y at or below fromY
}

export function maskFromAlpha(
  alpha: Uint8ClampedArray,
  w: number,
  h: number,
  scale: number,
  threshold = 128,
): TextMask {
  const base = new Uint8Array(w * h);
  for (let i = 0; i < base.length; i++) base[i] = alpha[i] >= threshold ? 1 : 0;
  // Particles write into a working copy so reset() can drop everything they added.
  const cells = base.slice();

  const cell = (v: number) => Math.floor(v / scale);
  const solidAt = (cx: number, cy: number) =>
    cx >= 0 && cy >= 0 && cx < w && cy < h && cells[cy * w + cx] === 1;

  return {
    width: w * scale,
    height: h * scale,
    scale,
    isSolid: (x, y) => solidAt(cell(x), cell(y)),
    markSolid(x, y, r) {
      // Cells whose centre lies within r of the point; a radius smaller than a
      // cell still marks the cell containing the point.
      const reach = Math.max(r, scale / 2);
      for (let cy = cell(y - reach); cy <= cell(y + reach); cy++) {
        for (let cx = cell(x - reach); cx <= cell(x + reach); cx++) {
          if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
          const dx = (cx + 0.5) * scale - x;
          const dy = (cy + 0.5) * scale - y;
          if (dx * dx + dy * dy <= reach * reach) cells[cy * w + cx] = 1;
        }
      }
    },
    reset() {
      cells.set(base);
    },
    topEdgeAt(x, fromY) {
      const cx = cell(x);
      if (cx < 0 || cx >= w) return null;
      for (let cy = Math.max(0, cell(fromY)); cy < h; cy++) {
        if (cells[cy * w + cx] === 1) return cy * scale;
      }
      return null;
    },
  };
}

const emptyMask = (w: number, h: number, scale: number) =>
  maskFromAlpha(new Uint8ClampedArray(w * h), w, h, scale);

// Draws each `.glyph` element on its own, at the position the browser laid it
// out. Drawing the whole string in one fillText call would let the canvas apply
// its own kerning and letter-spacing, which differ from the DOM's (each glyph is
// an inline-block, so the DOM applies no kerning between them); the error grows
// along the word until the last letters miss by several pixels. Per-glyph drawing
// pins every letter to its measured box, so drift cannot accumulate.
export function buildTextMask(
  letters: HTMLElement[],
  vw: number,
  vh: number,
  scale: number,
): TextMask {
  const w = Math.max(1, Math.ceil(vw / scale));
  const h = Math.max(1, Math.ceil(vh / scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return emptyMask(w, h, scale);

  ctx.scale(1 / scale, 1 / scale);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  for (const el of letters) {
    const text = el.textContent ?? '';
    const rect = el.getBoundingClientRect();
    if (!text.trim() || rect.width === 0 || rect.bottom < 0 || rect.top > vh) continue;

    const style = getComputedStyle(el);
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const m = ctx.measureText(text);
    // An inline-block's height is its line-height. CSS centres the font's
    // ascent + descent inside it (half-leading above and below), so the baseline
    // sits half the leftover space plus the ascent below the box top. The font
    // bounding box metrics are exactly the ascent and descent CSS uses. Chrome
    // floors the half-leading to a whole pixel; without the floor the mask sat
    // half a pixel low whenever the leftover space was odd.
    const content = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
    const halfLeading = Math.floor((rect.height - content) / 2);
    const baseline = rect.top + halfLeading + m.fontBoundingBoxAscent;
    ctx.fillText(text, rect.left, baseline);
  }

  const rgba = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8ClampedArray(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
  return maskFromAlpha(alpha, w, h, scale);
}
