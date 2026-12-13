/**
 * Turns a close-up photo of cloth into a tile that repeats without seams, for filling the
 * design sketch. Two steps, both on a small canvas in the browser:
 *
 *  1. Even out the light. Photos of satin-finish cloth like shadda have a broad sheen
 *     across them; tiled, that sheen repeats as bright stripes. We estimate the light by
 *     shrinking the photo to a few pixels and scaling it back up (a very soft blur that
 *     needs no edge padding), then divide it out so only the weave remains.
 *  2. Hide the joins. The tile is blended with a copy of itself shifted by half its size,
 *     weighted towards the copy near the edges. Each edge then shows the copy's middle,
 *     which wraps onto the opposite edge exactly, so neighbouring tiles meet invisibly.
 *
 * Returns a data URL, or null if the photo can't be read (a server that doesn't allow
 * cross-origin reads, for example). Callers then tile the photo as it is.
 */
const SIZE = 320; // px: sharp at the sketch's tile size on high-density screens
const cache = new Map();

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // Cloudinary and our own /media allow it; needed to read pixels
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function build(src) {
  const img = await loadImage(src);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d', { willReadFrequently: true });

  // Square crop from the middle, the same framing as the swatch chips.
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
  const photo = g.getImageData(0, 0, SIZE, SIZE); // throws if the image is cross-origin without CORS

  // 1. The light across the photo: shrink to 6 x 6, then stretch back with smoothing.
  const small = document.createElement('canvas');
  small.width = small.height = 6;
  const sg = small.getContext('2d');
  sg.imageSmoothingQuality = 'high';
  sg.drawImage(canvas, 0, 0, 6, 6);
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, SIZE, SIZE);
  const light = g.getImageData(0, 0, SIZE, SIZE).data;

  const px = photo.data;
  const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  let mean = 0;
  for (let i = 0; i < light.length; i += 4) mean += lum(light, i);
  mean /= light.length / 4;
  for (let i = 0; i < px.length; i += 4) {
    const k = mean / Math.max(lum(light, i), 1);
    px[i] = Math.min(255, px[i] * k);
    px[i + 1] = Math.min(255, px[i + 1] * k);
    px[i + 2] = Math.min(255, px[i + 2] * k);
  }

  // 2. Blend with a half-shifted copy, one direction at a time. Across x first: near the
  //    left and right edges the copy shows, and its own join (at the middle column) sits
  //    where the original shows. Then the same down y on that result, which keeps the x
  //    joins hidden because every column is treated alike.
  const half = SIZE / 2;
  const weight = (p) => Math.min(1, Math.max(0, (Math.abs(p + 0.5 - half) / half - 0.4) / 0.55)) ** 1.5; // 0 middle → 1 edge
  const blend = (src, horizontal) => {
    const dst = new Uint8ClampedArray(src.length);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const w = weight(horizontal ? x : y);
        const i = (y * SIZE + x) * 4;
        const j = horizontal ? (y * SIZE + ((x + half) % SIZE)) * 4 : (((y + half) % SIZE) * SIZE + x) * 4;
        for (let c = 0; c < 3; c++) dst[i + c] = src[i + c] * (1 - w) + src[j + c] * w;
        dst[i + 3] = 255;
      }
    }
    return dst;
  };
  g.putImageData(new ImageData(blend(blend(px, true), false), SIZE, SIZE), 0, 0);
  return canvas.toDataURL('image/jpeg', 0.88);
}

/** A seamless tile for `src` (cached per photo), or null if it can't be made. */
export function fabricTile(src) {
  if (!src || typeof document === 'undefined') return Promise.resolve(null);
  if (!cache.has(src)) cache.set(src, build(src).catch(() => null));
  return cache.get(src);
}
