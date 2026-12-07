import { Helmet } from 'react-helmet-async';
import { useLocation } from 'react-router-dom';
import { site } from '@/config/site';
import { imageUrl } from '@/lib/media';
import { siteOrigin } from '@/lib/origin';

/**
 * Per-page title, description, canonical link, Open Graph/Twitter tags and
 * structured data. `jsonLd` takes one object or a list (nulls are skipped).
 * Link previews on WhatsApp and friends are served by the API's share pages,
 * because their crawlers don't run JavaScript (see client/vercel.json).
 */
export function Seo({ title, description, image, noindex, jsonLd, type = 'website', children }) {
  const { pathname } = useLocation();
  const fullTitle = title ? `${title} · ${site.name}` : `${site.name} · Bespoke tailoring from the North`;
  const origin = siteOrigin();
  const url = `${origin}${pathname === '/' ? '' : pathname}`;
  const img = image ? (image.startsWith('http') ? imageUrl(image, { w: 1200, h: 630 }) : `${origin}${image}`) : null;
  const ld = [jsonLd].flat().filter(Boolean);
  return (
    <Helmet>
      <title>{fullTitle}</title>
      {description && <meta name="description" content={description} />}
      {!noindex && <link rel="canonical" href={url} />}
      <meta property="og:site_name" content={site.name} />
      <meta property="og:locale" content="en_NG" />
      <meta property="og:type" content={type} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:url" content={url} />
      {description && <meta property="og:description" content={description} />}
      {img && <meta property="og:image" content={img} />}
      <meta name="twitter:card" content={img ? 'summary_large_image' : 'summary'} />
      {noindex && <meta name="robots" content="noindex" />}
      {ld.map((d, i) => (
        // `<` escaped: prerendered pages carry this inside the HTML, where a stray </script>
        // in, say, an FAQ answer would otherwise end the element early.
        <script key={i} type="application/ld+json">
          {JSON.stringify(d).replace(/</g, '\\u003c')}
        </script>
      ))}
      {children}
    </Helmet>
  );
}
