/**
 * Defaults for every admin-editable setting, so a fresh database (or a key an
 * admin has never saved) behaves exactly like the seeded one.
 */
import { HOME_SECTIONS, HOME_PHOTO_SLOTS } from '@northwear/shared/constants';
import env from '../config/env.js';
import { getSetting } from './settings.js';

export const SETTING_DEFAULTS = {
  business: {
    name: 'North Wear',
    city: 'Kano',
    address: '14 Bompai Road, Nassarawa, Kano',
    phone: '+234 800 000 0000',
    whatsapp: '2348000000000',
    email: 'hello@northwear.ng',
    mapQuery: 'Bompai Road, Kano',
    social: { instagram: 'https://instagram.com/', tiktok: 'https://tiktok.com/', facebook: 'https://facebook.com/', x: 'https://x.com/' },
  },
  hours: [
    { day: 1, open: '09:00', close: '18:00' },
    { day: 2, open: '09:00', close: '18:00' },
    { day: 3, open: '09:00', close: '18:00' },
    { day: 4, open: '09:00', close: '18:00' },
    { day: 5, open: '14:30', close: '18:00' },
    { day: 6, open: '10:00', close: '16:00' },
  ],
  'tryon.quota': { guestPerDay: 2, userPerDay: 10 },
  'tryon.retentionDays': env.TRYON_RETENTION_DAYS,
  'tryon.credits': {
    enabled: true,
    packs: [
      { id: 'five', credits: 5, price: 1000 },
      { id: 'fifteen', credits: 15, price: 2500 },
      { id: 'forty', credits: 40, price: 5000 },
    ],
  },
  'orders.depositPct': 50,
  'orders.delivery': { homeState: 'Kano', local: 2500, nationwide: 6500, freeOver: 350000 },
  academy: { directorName: 'Hauwa Abdullahi', directorTitle: 'Director, North Wear Academy' },
  home: {
    announcement: {
      enabled: true,
      text: 'Sallah orders are open. Book your fitting early, our calendar fills up fast.',
      ctaLabel: 'Book a fitting',
      ctaTo: '/book',
    },
    hero: [
      {
        eyebrow: 'Bespoke, cut in Kano',
        title: 'Robes that fall the way they should',
        text: 'Kaftans, babban riga and suits, drafted from your own measurements and finished by hand.',
        ctaLabel: 'Book a fitting',
        ctaTo: '/book',
      },
      {
        eyebrow: 'New · AI Try-On',
        title: 'See it on you first',
        text: 'Upload one full-length photo and try any style and fabric in seconds, before a single thread is cut.',
        ctaLabel: 'Try it on yourself',
        ctaTo: '/try-on',
      },
    ],
    sections: Object.fromEntries(HOME_SECTIONS.values.map((k) => [k, true])),
  },
  // Replaced home page photos by slot ({ url, alt }); the site keeps its designed photo for any slot not here.
  'home.photos': {},
};

export const SETTING_DESCRIPTIONS = {
  business: 'Business details shown on the site and in emails',
  hours: 'Opening hours (day 0 = Sunday); bookings follow them',
  'tryon.quota': 'Daily AI try-on limits',
  'tryon.retentionDays': 'Days before try-on photos are deleted',
  'tryon.credits': 'Try-on credit packs people can buy',
  'orders.depositPct': 'Deposit percentage for the deposit payment plan',
  'orders.delivery': 'Delivery fees in naira',
  academy: 'Name and title printed on academy certificates',
  home: 'Home page: announcement bar, hero wording and which sections show',
  'home.photos': 'Home page photos an admin has replaced',
};

/** The replaced home page photos, keeping only well-formed entries for slots that still exist. */
export async function homePhotos() {
  const saved = (await readSetting('home.photos')) || {};
  return Object.fromEntries(HOME_PHOTO_SLOTS.values.filter((k) => saved[k]?.url).map((k) => [k, { url: saved[k].url, alt: saved[k].alt || '' }]));
}

/** A setting with its default filled in (objects are merged one level deep). */
export async function readSetting(key) {
  const fallback = SETTING_DEFAULTS[key];
  const value = await getSetting(key, fallback);
  if (fallback && value && typeof fallback === 'object' && !Array.isArray(fallback) && typeof value === 'object' && !Array.isArray(value)) {
    return { ...fallback, ...value };
  }
  return value ?? fallback;
}

/** What the public site needs: contact details, hours, the home page and whether credits are on sale. */
export async function publicSiteContent() {
  const [business, hours, home, credits, photos] = await Promise.all([readSetting('business'), readSetting('hours'), readSetting('home'), readSetting('tryon.credits'), homePhotos()]);
  const homeFull = {
    announcement: { ...SETTING_DEFAULTS.home.announcement, ...(home.announcement || {}) },
    hero: home.hero?.length === 2 ? home.hero : SETTING_DEFAULTS.home.hero,
    sections: { ...SETTING_DEFAULTS.home.sections, ...(home.sections || {}) },
    photos,
  };
  return { business, hours, home: homeFull, tryOnCredits: { enabled: !!credits.enabled } };
}
