/**
 * schema.org structured data, so search engines show prices, opening hours,
 * course details and FAQs right in the results. Each helper returns a plain
 * object for <Seo jsonLd={…} /> (null when there's nothing worth saying).
 */
import { openingHoursSpec } from '@northwear/shared/hours';
import { imageUrl } from './media';
import { siteOrigin as origin } from './origin';

export function localBusinessLd(site) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ClothingStore',
    '@id': `${origin()}/#business`,
    name: site.name,
    description: 'Bespoke kaftans, babban riga, suits and bridal wear, tailored in Northern Nigeria.',
    url: origin(),
    telephone: site.phone,
    email: site.email,
    priceRange: '₦₦',
    address: { '@type': 'PostalAddress', streetAddress: site.addressLine || site.address?.[0], addressLocality: site.city, addressRegion: 'Kano', addressCountry: 'NG' },
    ...(site.rawHours?.length ? { openingHoursSpecification: openingHoursSpec(site.rawHours) } : {}),
    sameAs: Object.values(site.social || {}).filter((u) => u && !/^https:\/\/(www\.)?[a-z]+\.com\/$/.test(u)),
  };
}

export function productLd(style) {
  if (!style) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: style.name,
    description: style.description,
    image: (style.images || []).slice(0, 4).map((i) => imageUrl(i.url, { w: 1200 })),
    url: `${origin()}/styles/${style.slug}`,
    brand: { '@type': 'Brand', name: 'North Wear' },
    category: style.categoryLabel || style.category,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'NGN',
      price: style.basePrice,
      availability: 'https://schema.org/MadeToOrder',
      url: `${origin()}/styles/${style.slug}`,
      seller: { '@id': `${origin()}/#business` },
    },
    ...(style.reviews?.count ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: style.reviews.average, reviewCount: style.reviews.count } } : {}),
  };
}

export function courseLd(p) {
  if (!p) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: p.title,
    description: p.summary || p.description,
    url: `${origin()}/academy/${p.slug}`,
    provider: { '@type': 'Organization', name: 'North Wear Academy', sameAs: origin() },
    ...(p.coverImage?.url ? { image: imageUrl(p.coverImage.url, { w: 1200 }) } : {}),
    offers: { '@type': 'Offer', category: 'Paid', price: p.fee, priceCurrency: 'NGN' },
    hasCourseInstance: (p.cohorts || [])
      .filter((c) => c.status === 'open')
      .slice(0, 3)
      .map((c) => ({
        '@type': 'CourseInstance',
        name: c.name,
        courseMode: p.mode === 'online' ? 'Online' : p.mode === 'hybrid' ? 'Blended' : 'Onsite',
        startDate: String(c.startDate).slice(0, 10),
        endDate: c.endDate ? String(c.endDate).slice(0, 10) : undefined,
        location: { '@type': 'Place', name: c.location || 'North Wear Workshop', address: { '@type': 'PostalAddress', addressLocality: 'Kano', addressCountry: 'NG' } },
        courseWorkload: `P${p.durationWeeks}W`,
      })),
  };
}

export function articleLd(post) {
  if (!post) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.excerpt,
    image: post.coverImage ? [imageUrl(post.coverImage, { w: 1200, h: 630 })] : undefined,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt || post.publishedAt,
    author: { '@type': 'Person', name: post.author?.name || 'North Wear' },
    publisher: { '@type': 'Organization', name: 'North Wear', url: origin() },
    mainEntityOfPage: `${origin()}/blog/${post.slug}`,
  };
}

export function faqLd(items) {
  if (!items?.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
  };
}

/** [['Journal', '/blog'], ['A story']] → BreadcrumbList (the last crumb is the page itself). */
export function breadcrumbLd(crumbs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, ...(path ? { item: `${origin()}${path}` } : {}) })),
  };
}
