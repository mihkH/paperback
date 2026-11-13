// Generates the PWA icons into public/icons. Run with `npm run icons`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

const GREEN = [0x2e, 0x7d, 0x5b];
const WHITE = [255, 255, 255];
const ORANGE = [0xf2, 0x8c, 0x28];
const SS = 4; // supersampling factor

function inRoundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

function inTriangle(x, y, [ax, ay], [bx, by], [cx, cy]) {
  const d = (px, py, qx, qy, rx, ry) => (px - rx) * (qy - ry) - (qx - rx) * (py - ry);
  const d1 = d(x, y, ax, ay, bx, by);
  const d2 = d(x, y, bx, by, cx, cy);
  const d3 = d(x, y, cx, cy, ax, ay);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

/**
 * @param size output pixels
 * @param opts.maskable full-bleed background and a smaller mark inside the 80% safe zone
 * @param opts.rounded rounded-corner background (transparent corners)
 */
function render(size, { maskable = false, rounded = true } = {}) {
  const png = new PNG({ width: size, height: size });
  // Mark scale: maskable keeps everything within the central safe zone.
  const k = maskable ? 0.62 : 0.8;
  const c = size / 2;
  const half = (size * k) / 2;
  // Page: portrait rectangle.
  const pw = half * 0.78;
  const ph = half;
  const px0 = c - pw, px1 = c + pw, py0 = c - ph, py1 = c + ph;
  const pr = size * 0.04;
  // Play triangle centred on the page.
  const ts = ph * 0.5;
  const tri = [
    [c - ts * 0.55, c - ts],
    [c - ts * 0.55, c + ts],
    [c + ts * 0.95, c],
  ];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const fx = x + (sx + 0.5) / SS;
          const fy = y + (sy + 0.5) / SS;
          let col = null;
          const bgOk = maskable || !rounded ? true : inRoundRect(fx, fy, 0, 0, size, size, size * 0.22);
          if (bgOk) col = GREEN;
          if (col && inRoundRect(fx, fy, px0, py0, px1, py1, pr)) col = WHITE;
          if (col === WHITE && inTriangle(fx, fy, tri[0], tri[1], tri[2])) col = ORANGE;
          if (col) {
            r += col[0]; g += col[1]; b += col[2]; a += 1;
          }
        }
      }
      const i = (y * size + x) * 4;
      const n = SS * SS;
      png.data[i] = a ? Math.round(r / a) : 0;
      png.data[i + 1] = a ? Math.round(g / a) : 0;
      png.data[i + 2] = a ? Math.round(b / a) : 0;
      png.data[i + 3] = Math.round((a / n) * 255);
    }
  }
  return PNG.sync.write(png);
}

const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL('icon-192.png', out), render(192));
writeFileSync(new URL('icon-512.png', out), render(512));
writeFileSync(new URL('maskable-512.png', out), render(512, { maskable: true }));
// iOS applies its own mask, so the touch icon is full-bleed.
writeFileSync(new URL('apple-touch-icon.png', out), render(180, { rounded: false }));
console.log('icons written to public/icons');
