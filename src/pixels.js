import { PNG } from 'pngjs';

export function decode(buffer) { return PNG.sync.read(buffer); }
export function pixelIndex(image, x, y) { return (y * image.width + x) * 4; }

export function distance(a, i, b, j = i) {
  return Math.max(Math.abs(a[i] - b[j]), Math.abs(a[i+1] - b[j+1]), Math.abs(a[i+2] - b[j+2]));
}

const linear = Array.from({ length: 256 }, (_, index) => {
  const value = index / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
});
function luminance(data, i) {
  return 0.2126 * linear[data[i]] + 0.7152 * linear[data[i+1]] + 0.0722 * linear[data[i+2]];
}
export function ratio(fg, i, bg, j = i) {
  const a = luminance(fg, i);
  const b = luminance(bg, j);
  return (Math.max(a,b) + 0.05) / (Math.min(a,b) + 0.05);
}

export function region(image, rect, pad = 0) {
  return {
    left: Math.max(0, Math.min(image.width, Math.floor(rect.x - pad))),
    top: Math.max(0, Math.min(image.height, Math.floor(rect.y - pad))),
    right: Math.max(0, Math.min(image.width, Math.ceil(rect.x + rect.width + pad))),
    bottom: Math.max(0, Math.min(image.height, Math.ceil(rect.y + rect.height + pad))),
  };
}

export function flat(image, area, tolerance = 5) {
  const {left, top, right, bottom} = area;
  if (right <= left || bottom <= top) return false;
  const reference = pixelIndex(image, Math.floor((left + right) / 2), Math.floor((top + bottom) / 2));
  for (let y = top; y < bottom; y += 3) {
    for (let x = left; x < right; x += 3) {
      if (distance(image.data, pixelIndex(image,x,y), image.data, reference) > tolerance) return false;
    }
  }
  return true;
}
