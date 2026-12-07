/**
 * The home page's photos, slot by slot: what each one shows until an admin replaces it
 * (Admin → Content → Home page photos), and how the admin page labels it.
 * The slot names are shared with the API (HOME_PHOTO_SLOTS).
 */
import { photos } from './photos';

const d = (src, alt) => ({ src, alt });

export const HOME_PHOTO_DEFAULTS = {
  heroLeft: d(photos.heroRobe, 'A man in a green embroidered agbada and cap holding a carved staff'),
  heroRight: d(photos.heroTryOn, 'A man in a tan patterned agbada standing on a residential street'),
  serviceBespoke: d(photos.bespoke, 'A tailor in a white shirt working at a sewing machine'),
  serviceMeasure: d(photos.measure, 'Hands drawing on a clothing pattern with chalk'),
  serviceGroup: d(photos.cutting, 'Tailoring scissors and a tape measure on white cloth'),
  category_babban_riga: d(photos.categories.babban_riga, 'Man in a flowing white robe'),
  category_kaftan: d(photos.categories.kaftan, 'Man in a soft pink kaftan'),
  category_senator: d(photos.categories.senator, 'Man in a tailored senator outfit'),
  category_suit: d(photos.categories.suit, 'Man in a grey suit'),
  category_abaya: d(photos.categories.abaya, 'Woman in a blue satin kaftan and headwrap'),
  category_bridal: d(photos.categories.bridal, 'Woman in an embellished red gown'),
  category_gown: d(photos.categories.gown, 'Woman in a printed African gown'),
  category_caps: d(photos.categories.caps, 'Man in a white shirt and cap'),
  tryOn: d(photos.heroTryOn, 'Example try-on: a man in a tan agbada'),
  weddingMain: d(photos.couple, 'A couple in matching olive green Nigerian wedding attire'),
  weddingSide: d(photos.womenswear, 'A woman in a blue satin kaftan and headwrap'),
  testimonials: d(photos.workshop, ''),
  academy: d(photos.academy, 'Students sewing at machines in the North Wear workshop'),
  visit: d(photos.fabrics, 'Shelves of colourful fabric rolls'),
  ...Object.fromEntries(photos.gallery.map((src, i) => [`gallery${i + 1}`, d(src, '')])),
};

/** How the admin page groups and labels the slots. `ratio` is the shape the photo is shown in. */
const PORTRAIT = 4 / 5;
export const HOME_PHOTO_GROUPS = [
  {
    title: 'Hero',
    hint: 'The two big photos at the top. Tall photos work best, with the person’s face in the upper half.',
    slots: [
      { key: 'heroLeft', label: 'Left panel (tailoring)', ratio: PORTRAIT },
      { key: 'heroRight', label: 'Right panel (try-on)', ratio: PORTRAIT },
    ],
  },
  {
    title: 'Services',
    slots: [
      { key: 'serviceBespoke', label: 'Hand-finished bespoke', ratio: PORTRAIT },
      { key: 'serviceMeasure', label: 'Made to measure', ratio: PORTRAIT },
      { key: 'serviceGroup', label: 'Weddings & group orders', ratio: PORTRAIT },
    ],
  },
  {
    title: 'Shop by garment',
    hint: 'One photo for each garment tile.',
    slots: [
      { key: 'category_babban_riga', label: 'Babban Riga', ratio: PORTRAIT },
      { key: 'category_kaftan', label: 'Kaftans', ratio: PORTRAIT },
      { key: 'category_senator', label: 'Senator', ratio: PORTRAIT },
      { key: 'category_suit', label: 'Suits', ratio: PORTRAIT },
      { key: 'category_abaya', label: 'Abaya', ratio: PORTRAIT },
      { key: 'category_bridal', label: 'Bridal', ratio: PORTRAIT },
      { key: 'category_gown', label: 'Gowns', ratio: PORTRAIT },
      { key: 'category_caps', label: 'Caps', ratio: PORTRAIT },
    ],
  },
  {
    title: 'Features',
    slots: [
      { key: 'tryOn', label: 'AI Try-On band', ratio: PORTRAIT },
      { key: 'weddingMain', label: 'Weddings, large photo', ratio: PORTRAIT },
      { key: 'weddingSide', label: 'Weddings, small photo', ratio: 3 / 4 },
      { key: 'testimonials', label: 'Behind the testimonials', ratio: 16 / 9, decorative: true },
      { key: 'academy', label: 'Academy band', ratio: 4 / 3 },
      { key: 'visit', label: 'Visit the workshop', ratio: PORTRAIT },
    ],
  },
  {
    title: 'Gallery: “Worn by you”',
    hint: 'Six looks from clients. Each links to your Instagram.',
    slots: [1, 2, 3, 4, 5, 6].map((n) => ({ key: `gallery${n}`, label: `Look ${n}`, ratio: PORTRAIT, decorative: true })),
  },
];
