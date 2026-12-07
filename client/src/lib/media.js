/**
 * Responsive image helpers. Works with Cloudinary (our uploads) and Unsplash
 * (demo photography): both can resize and serve AVIF/WebP on the fly.
 */
const isUnsplash = (src) => src.includes('images.unsplash.com');
const isCloudinary = (src) => src.includes('res.cloudinary.com') && src.includes('/upload/');

export function imageUrl(src, { w, h, q = 72, fit = 'crop', focus } = {}) {
  if (!src) return '';
  if (isUnsplash(src)) {
    const url = new URL(src);
    url.searchParams.set('auto', 'format');
    url.searchParams.set('fit', fit);
    url.searchParams.set('q', String(q));
    if (w) url.searchParams.set('w', String(w));
    if (h) url.searchParams.set('h', String(h));
    if (focus) url.searchParams.set('crop', focus); // e.g. 'faces', 'entropy'
    return url.toString();
  }
  if (isCloudinary(src)) {
    const t = ['f_auto', `q_${q === 72 ? 'auto' : q}`, w && `w_${w}`, h && `h_${h}`, (w || h) && 'c_fill', focus === 'faces' && 'g_faces']
      .filter(Boolean)
      .join(',');
    return src.replace('/upload/', `/upload/${t}/`);
  }
  return src;
}

const WIDTHS = [360, 540, 720, 960, 1280, 1600, 2048];

/** Builds a srcset. `ratio` (width / height) keeps crops consistent across sizes. */
export function srcSet(src, { ratio, widths = WIDTHS, ...opts } = {}) {
  if (!src || !(isUnsplash(src) || isCloudinary(src))) return undefined;
  return widths.map((w) => `${imageUrl(src, { ...opts, w, h: ratio ? Math.round(w / ratio) : undefined })} ${w}w`).join(', ');
}

/** A tiny, heavily compressed version shown blurred while the real image loads. */
export function placeholderUrl(src, ratio) {
  if (!src || !(isUnsplash(src) || isCloudinary(src))) return undefined;
  return imageUrl(src, { w: 24, h: ratio ? Math.round(24 / ratio) : undefined, q: 30 });
}
