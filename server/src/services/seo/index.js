/**
 * Search engines and link previews.
 *
 * - sitemap.xml and robots.txt, built from what is published right now.
 * - Share pages: WhatsApp, Facebook, X and friends don't run JavaScript, so a
 *   link to a style shows a bare title. The host sends their crawlers (by user
 *   agent, see client/vercel.json) to /api/v1/share?path=…, which answers with
 *   the right title, description and picture, then forwards real people on.
 * - Open Graph cards: a branded 1200×630 picture per style, programme, job and
 *   story, drawn with sharp and cached.
 */
import path from 'node:path';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { JOB_TYPE_LABELS } from '@northwear/shared/constants';
import env from '../../config/env.js';
import logger from '../../config/logger.js';
import { Style, Collection, Fabric, Programme, Job, BlogPost, MarketCategory, Product } from '../../models/index.js';
import { localStorage } from '../storage/local.js';
import { homePhotos } from '../siteSettings.js';

const SITE = () => env.CLIENT_URL.replace(/\/$/, '');
const naira = (n) => `₦${Math.round(n).toLocaleString('en-NG')}`;
const xml = (s = '') => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);
const clip = (s = '', n = 160) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : s);

/** Pages that exist for everyone, with how often they tend to change. */
const STATIC_PAGES = [
  ['/', 'daily', 1.0],
  ['/collections', 'daily', 0.9],
  ['/fabrics', 'weekly', 0.7],
  ['/market', 'daily', 0.8],
  ['/try-on', 'monthly', 0.8],
  ['/book', 'monthly', 0.7],
  ['/academy', 'weekly', 0.8],
  ['/careers', 'weekly', 0.6],
  ['/careers/apprenticeship', 'monthly', 0.6],
  ['/blog', 'weekly', 0.6],
  ['/about', 'monthly', 0.5],
  ['/contact', 'yearly', 0.5],
  ['/faq', 'monthly', 0.5],
  ['/privacy', 'yearly', 0.2],
  ['/terms', 'yearly', 0.2],
  ['/verify', 'yearly', 0.3],
];

export async function sitemapXml() {
  const pub = { published: true };
  const [styles, collections, fabrics, programmes, jobs, posts, shelves, products] = await Promise.all([
    Style.find(pub, 'slug updatedAt').lean(),
    Collection.find(pub, 'slug updatedAt').lean(),
    Fabric.find(pub, 'slug updatedAt').lean(),
    Programme.find(pub, 'slug updatedAt').lean(),
    Job.find({ open: true }, 'slug updatedAt').lean(),
    BlogPost.find(pub, 'slug updatedAt').lean(),
    MarketCategory.find(pub, 'slug updatedAt').lean(),
    Product.find(pub, 'slug updatedAt').lean(),
  ]);
  const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : undefined);
  const urls = [
    ...STATIC_PAGES.map(([p, freq, pr]) => ({ loc: p, freq, pr })),
    ...collections.map((d) => ({ loc: `/collections/${d.slug}`, mod: day(d.updatedAt), freq: 'weekly', pr: 0.8 })),
    ...styles.map((d) => ({ loc: `/styles/${d.slug}`, mod: day(d.updatedAt), freq: 'weekly', pr: 0.8 })),
    ...fabrics.map((d) => ({ loc: `/fabrics/${d.slug}`, mod: day(d.updatedAt), freq: 'monthly', pr: 0.5 })),
    ...programmes.map((d) => ({ loc: `/academy/${d.slug}`, mod: day(d.updatedAt), freq: 'weekly', pr: 0.7 })),
    ...jobs.map((d) => ({ loc: `/careers/${d.slug}`, mod: day(d.updatedAt), freq: 'weekly', pr: 0.5 })),
    ...posts.map((d) => ({ loc: `/blog/${d.slug}`, mod: day(d.updatedAt), freq: 'monthly', pr: 0.6 })),
    ...shelves.map((d) => ({ loc: `/market/c/${d.slug}`, mod: day(d.updatedAt), freq: 'weekly', pr: 0.6 })),
    ...products.map((d) => ({ loc: `/market/${d.slug}`, mod: day(d.updatedAt), freq: 'weekly', pr: 0.6 })),
  ];
  const body = urls
    .map((u) => `  <url><loc>${xml(SITE() + u.loc)}</loc>${u.mod ? `<lastmod>${u.mod}</lastmod>` : ''}<changefreq>${u.freq}</changefreq><priority>${u.pr.toFixed(1)}</priority></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export const robotsTxt = () =>
  [
    'User-agent: *',
    'Allow: /',
    'Disallow: /account',
    'Disallow: /admin',
    'Disallow: /checkout',
    'Disallow: /cart',
    'Disallow: /learn',
    'Disallow: /careers/apply',
    'Disallow: /academy/enrol',
    '',
    `Sitemap: ${SITE()}/sitemap.xml`,
    '',
  ].join('\n');

/* ───────────────────────── Page meta ───────────────────────── */

const DEFAULT_DESCRIPTION = 'Bespoke kaftans, babban riga, senators, suits and bridal, cut to your measurements in Kano. Try any style on yourself with one photo.';

const STATIC_META = {
  '/': { title: 'North Wear · Bespoke tailoring from the North', description: DEFAULT_DESCRIPTION },
  '/collections': { title: 'Collections', description: 'Kaftans, babban riga, senators, suits and bridal, each cut to your measurements.' },
  '/market': { title: 'The Market', description: 'Ready-to-wear kaftans and jalabiya, shadda and lace by the yard, caps and accessories from our Kano workshop.' },
  '/fabrics': { title: 'Fabric library', description: 'Brocade, cashmere wool, voile, atiku and lace, chosen for the Northern climate.' },
  '/try-on': { title: 'AI Try-On', description: 'Upload one full-length photo and try any style and fabric on yourself in seconds.' },
  '/book': { title: 'Book a fitting', description: 'Fittings, consultations, measurements and home visits in Kano.' },
  '/academy': { title: 'The Academy', description: 'Learn to cut and sew from our master tailors. Paid in instalments, with a certificate at the end.' },
  '/careers': { title: 'Careers', description: 'Join the workshop: master tailors, embroiderers and stylists.' },
  '/careers/apprenticeship': { title: 'Apprenticeships', description: 'A 12-month tailoring apprenticeship in Kano: learn at the bench beside master tailors and pay in parts.' },
  '/blog': { title: 'Journal', description: 'Notes from the workshop: fabric, fit and the people who wear our clothes.' },
  '/about': { title: 'Our story', description: 'A tailoring house in Kano, built on fittings, hand finishing and the people who taught us.' },
  '/contact': { title: 'Contact', description: 'Visit the workshop in Kano, call, WhatsApp or write to us.' },
  '/faq': { title: 'Questions & answers', description: 'Orders, measurements, delivery, payments, the AI try-on and the Academy.' },
  '/privacy': { title: 'Privacy', description: 'What North Wear keeps about you, why, for how long, and how to have it removed.' },
  '/terms': { title: 'Terms of sale', description: 'How ordering, paying, alterations and bringing your own fabric work at North Wear.' },
};

/** Title, description, picture and type for any public path, or null for pages we don't describe. */
export async function pageMeta(rawPath) {
  const p = `/${String(rawPath || '/').replace(/^\/+/, '').split(/[?#]/)[0]}`.replace(/\/$/, '') || '/';
  const [, section, slug] = p.split('/');
  const og = (kind) => `${SITE()}/api/v1/og/${kind}/${encodeURIComponent(slug)}.jpg`;

  if (STATIC_META[p]) return { path: p, type: 'website', image: `${SITE()}/api/v1/og/page/home.jpg`, ...STATIC_META[p] };
  if (!slug) return null;

  switch (section) {
    case 'styles': {
      const s = await Style.findOne({ slug, published: true }, 'name description basePrice').lean();
      return s && { path: p, type: 'product', title: s.name, description: clip(`${s.description || ''} From ${naira(s.basePrice)}, cut to your measurements.`.trim()), image: og('style') };
    }
    case 'collections': {
      const c = await Collection.findOne({ slug, published: true }, 'name description').lean();
      return c && { path: p, type: 'website', title: c.name, description: clip(c.description || DEFAULT_DESCRIPTION), image: og('collection') };
    }
    case 'fabrics': {
      const f = await Fabric.findOne({ slug, published: true }, 'name description').lean();
      return f && { path: p, type: 'website', title: f.name, description: clip(f.description || 'From the North Wear fabric library.'), image: og('fabric') };
    }
    case 'academy': {
      const pr = await Programme.findOne({ slug, published: true }, 'title summary durationWeeks fee').lean();
      return pr && { path: p, type: 'website', title: pr.title, description: clip(pr.summary || `${pr.durationWeeks} weeks at the North Wear Academy.`), image: og('programme') };
    }
    case 'careers': {
      const j = await Job.findOne({ slug, open: true }, 'title summary location').lean();
      return j && { path: p, type: 'website', title: j.title, description: clip(j.summary || `Join the North Wear workshop in ${j.location}.`), image: og('job') };
    }
    case 'market': {
      // /market/c/<shelf> or /market/<product>
      if (slug === 'c') {
        const shelf = p.split('/')[3];
        const c = shelf && (await MarketCategory.findOne({ slug: shelf, published: true }, 'name description').lean());
        return c && { path: p, type: 'website', title: `${c.name} · Market`, description: clip(c.description || STATIC_META['/market'].description), image: `${SITE()}/api/v1/og/page/home.jpg` };
      }
      const pr = await Product.findOne({ slug, published: true }, 'name summary price unit images').lean();
      return pr && { path: p, type: 'product', title: pr.name, description: clip(`${pr.summary || ''} ${naira(pr.price)}${pr.unit && pr.unit !== 'piece' ? ` per ${pr.unit}` : ''} in the North Wear Market.`.trim()), image: pr.images?.[0]?.url || `${SITE()}/api/v1/og/page/home.jpg` };
    }
    case 'blog': {
      const b = await BlogPost.findOne({ slug, published: true }, 'title excerpt').lean();
      return b && { path: p, type: 'article', title: b.title, description: clip(b.excerpt || ''), image: og('post') };
    }
    default:
      return null;
  }
}

/** The page link crawlers read. People who land here are sent straight on. */
export async function shareHtml(rawPath) {
  const meta = (await pageMeta(rawPath)) || { path: '/', type: 'website', ...STATIC_META['/'], image: `${SITE()}/api/v1/og/page/home.jpg` };
  const url = SITE() + (meta.path === '/' ? '' : meta.path);
  const title = meta.title.includes('North Wear') ? meta.title : `${meta.title} · North Wear`;
  const e = xml;
  return `<!DOCTYPE html>
<html lang="en-NG"><head>
<meta charset="utf-8">
<title>${e(title)}</title>
<meta name="description" content="${e(meta.description)}">
<link rel="canonical" href="${e(url)}">
<meta property="og:site_name" content="North Wear">
<meta property="og:locale" content="en_NG">
<meta property="og:type" content="${meta.type}">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(meta.description)}">
<meta property="og:url" content="${e(url)}">
<meta property="og:image" content="${e(meta.image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${e(title)}">
<meta name="twitter:description" content="${e(meta.description)}">
<meta name="twitter:image" content="${e(meta.image)}">
<meta http-equiv="refresh" content="0;url=${e(url)}">
</head><body><p><a href="${e(url)}">${e(title)}</a></p></body></html>`;
}

/* ───────────────────────── Open Graph cards ───────────────────────── */

const W = 1200;
const H = 630;
const PHOTO_W = 520;
const cache = new Map(); // key → { jpg, at }
const CACHE_MAX = 200;
const CACHE_MS = 6 * 60 * 60 * 1000;

/** What goes on a card: eyebrow, title, a detail line and a photo. */
async function cardContent(kind, slug) {
  switch (kind) {
    case 'style': {
      const s = await Style.findOne({ slug, published: true }, 'name basePrice images category updatedAt').lean();
      return s && { eyebrow: 'Bespoke', title: s.name, detail: `From ${naira(s.basePrice)} · cut to your measurements`, photo: s.images?.[0]?.url, v: s.updatedAt };
    }
    case 'collection': {
      const c = await Collection.findOne({ slug, published: true }, 'name coverImage updatedAt').lean();
      return c && { eyebrow: 'Collection', title: c.name, detail: 'Tailored in Kano', photo: c.coverImage?.url, v: c.updatedAt };
    }
    case 'fabric': {
      const f = await Fabric.findOne({ slug, published: true }, 'name images swatch material origin pricePerYard updatedAt').lean();
      return f && { eyebrow: 'Fabric library', title: f.name, detail: [f.material, f.origin, `${naira(f.pricePerYard)} a yard`].filter(Boolean).join(' · '), photo: f.images?.[0]?.url || f.swatch?.url, v: f.updatedAt };
    }
    case 'programme': {
      const p = await Programme.findOne({ slug, published: true }, 'title durationWeeks fee coverImage updatedAt').lean();
      return p && { eyebrow: 'The Academy', title: p.title, detail: `${p.durationWeeks} weeks · ${naira(p.fee)}`, photo: p.coverImage?.url, v: p.updatedAt };
    }
    case 'job': {
      const j = await Job.findOne({ slug, open: true }, 'title type location updatedAt').lean();
      return j && { eyebrow: 'We’re hiring', title: j.title, detail: `${JOB_TYPE_LABELS[j.type] || 'Role'} · ${j.location}`, photo: null, v: j.updatedAt };
    }
    case 'post': {
      const b = await BlogPost.findOne({ slug, published: true }, 'title coverImage readMinutes updatedAt').lean();
      return b && { eyebrow: 'Journal', title: b.title, detail: `${b.readMinutes || 1} min read`, photo: b.coverImage, v: b.updatedAt };
    }
    case 'page': {
      // The home page's left hero photo, so a replaced photo also shows when the site is shared.
      const photo = (await homePhotos()).heroLeft?.url || 'https://images.unsplash.com/photo-1788035962791-b12a5b5c59dd';
      return { eyebrow: 'Bespoke · Arewa', title: 'Robes that fall the way they should', detail: 'Kaftans, babban riga and suits, cut in Kano', photo, v: `home:${photo}` };
    }
    default:
      return null;
  }
}

/** A remote or local photo as a buffer, sized for the card. Null when it can't be fetched. */
async function loadPhoto(src) {
  if (!src) return null;
  try {
    let buf;
    if (src.startsWith('/api/v1/media/')) {
      const rel = src.replace('/api/v1/media/', '');
      const file = path.resolve(localStorage.publicDir, rel);
      if (!file.startsWith(path.resolve(localStorage.publicDir))) return null;
      buf = await fs.readFile(file);
    } else if (/^https:\/\//.test(src)) {
      let url = src;
      if (src.includes('images.unsplash.com')) {
        const u = new URL(src);
        u.searchParams.set('w', String(PHOTO_W * 2));
        u.searchParams.set('h', String(H * 2));
        u.searchParams.set('fit', 'crop');
        u.searchParams.set('fm', 'jpg');
        url = u.toString();
      } else if (src.includes('res.cloudinary.com') && src.includes('/upload/')) {
        url = src.replace('/upload/', `/upload/c_fill,w_${PHOTO_W * 2},h_${H * 2},f_jpg,q_80/`);
      }
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) return null;
      buf = Buffer.from(await res.arrayBuffer());
    } else {
      return null;
    }
    return await sharp(buf).resize(PHOTO_W, H, { fit: 'cover', position: 'attention' }).jpeg({ quality: 82 }).toBuffer();
  } catch (err) {
    logger.warn({ err: err.message, src }, 'OG card: photo unavailable');
    return null;
  }
}

/** Breaks a title into lines of roughly `max` characters (serif at this size runs ~0.5em a letter). */
function wrap(text, max, lines) {
  const words = String(text).split(/\s+/);
  const out = [''];
  for (const w of words) {
    const cur = out.at(-1);
    if (!cur) out[out.length - 1] = w;
    else if (`${cur} ${w}`.length <= max) out[out.length - 1] = `${cur} ${w}`;
    else out.push(w);
  }
  if (out.length > lines) {
    out.length = lines;
    out[lines - 1] = `${out[lines - 1].replace(/\s+\S*$/, '')}…`;
  }
  return out;
}

function cardSvg({ eyebrow, title, detail, withPhoto }) {
  const textW = withPhoto ? W - PHOTO_W : W;
  const size = title.length > 40 ? 58 : 68;
  const lines = wrap(title, Math.floor((textW - 160) / (size * 0.48)), 3);
  const e = xml;
  const top = 250 - (lines.length - 1) * (size * 0.55);
  const serif = "'Cormorant Garamond', 'Cormorant', Georgia, 'Times New Roman', serif";
  const sans = "Manrope, 'Segoe UI', Helvetica, Arial, sans-serif";
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#FAF8F4"/>
  <rect x="0" y="0" width="12" height="${H}" fill="#1F4D3A"/>
  <circle cx="110" cy="96" r="26" fill="none" stroke="#1C1C1C" stroke-width="1.6"/>
  <text x="110" y="106" text-anchor="middle" font-family="${serif}" font-size="30" fill="#1C1C1C">N</text>
  <text x="152" y="104" font-family="${serif}" font-size="26" letter-spacing="7" fill="#1C1C1C">NORTH WEAR</text>
  <text x="80" y="${top - 40}" font-family="${sans}" font-size="20" font-weight="600" letter-spacing="4" fill="#B8955A">${e(eyebrow.toUpperCase())}</text>
  ${lines.map((l, i) => `<text x="80" y="${top + size + i * size * 1.08}" font-family="${serif}" font-weight="600" font-size="${size}" fill="#1C1C1C">${e(l)}</text>`).join('\n  ')}
  <text x="80" y="${top + size + lines.length * size * 1.08 + 34}" font-family="${sans}" font-size="26" fill="#6B6B6B">${e(detail)}</text>
  <line x1="80" y1="${H - 92}" x2="${textW - 80}" y2="${H - 92}" stroke="#E7E2D9" stroke-width="2"/>
  <text x="80" y="${H - 52}" font-family="${sans}" font-size="20" letter-spacing="1" fill="#6B6B6B">northwear.ng · Kano, Nigeria</text>
</svg>`);
}

export async function ogImage(kind, slug) {
  const content = await cardContent(kind, slug);
  if (!content) return null;
  const key = `${kind}/${slug}@${content.v instanceof Date ? content.v.getTime() : content.v}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.jpg;

  const photo = await loadPhoto(content.photo);
  const layers = [{ input: cardSvg({ ...content, withPhoto: !!photo }), left: 0, top: 0 }];
  if (photo) layers.push({ input: photo, left: W - PHOTO_W, top: 0 });
  // JPEG keeps the card well under WhatsApp's ~300 KB preview limit; PNG of a photo is 500 KB+.
  const jpg = await sharp({ create: { width: W, height: H, channels: 3, background: '#FAF8F4' } }).composite(layers).jpeg({ quality: 84, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer();

  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, { jpg, at: Date.now() });
  return jpg;
}
