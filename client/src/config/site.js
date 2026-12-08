/**
 * Built-in defaults for the business details. The live values come from
 * Admin → Settings (served by /content/site, read with useSite()); these are
 * only shown until that first answer arrives.
 */
export const site = {
  name: 'North Wear',
  tagline: 'Bespoke · Arewa',
  city: 'Kano',
  country: 'Nigeria',
  address: ['North Wear Workshop', 'Kano, Nigeria'],
  mapQuery: 'Kano, Nigeria',
  phone: '+234 800 000 0000',
  whatsapp: '2348000000000', // international format, no "+"
  email: 'hello@northwear.ng',
  hours: [
    ['Monday – Thursday', '9:00 – 18:00'],
    ['Friday', '14:30 – 18:00'],
    ['Saturday', '10:00 – 16:00'],
    ['Sunday', 'Closed'],
  ],
  social: {
    instagram: 'https://instagram.com/',
    tiktok: 'https://tiktok.com/',
    facebook: 'https://facebook.com/',
    x: 'https://x.com/',
  },
  announcement: {
    id: 'sallah-2027',
    text: 'Sallah orders are open. Book your fitting early, our calendar fills up fast.',
    cta: { label: 'Book a fitting', to: '/book' },
  },
};

/**
 * The live copy of what an admin set in Settings (see hooks/useSite). Kept here
 * too so plain helpers like whatsappLink() use the current number.
 */
const live = { whatsapp: site.whatsapp };
export function applySiteContent(data) {
  if (data?.business?.whatsapp) live.whatsapp = data.business.whatsapp;
}

export const whatsappLink = (text = 'Salam, I would like to ask about a garment.') =>
  `https://wa.me/${live.whatsapp}?text=${encodeURIComponent(text)}`;

export const mainNav = [
  { label: 'Bespoke', to: '/collections' },
  { label: 'Market', to: '/market' },
  { label: 'Try-On', to: '/try-on' },
  { label: 'Fabrics', to: '/fabrics' },
  { label: 'Academy', to: '/academy' },
  { label: 'Careers', to: '/careers' },
  { label: 'Journal', to: '/blog' },
];

export const footerNav = {
  Explore: [
    { label: 'Collections', to: '/collections' },
    { label: 'The Market', to: '/market' },
    { label: 'Fabric library', to: '/fabrics' },
    { label: 'Try-On Studio', to: '/try-on' },
    { label: 'Book a fitting', to: '/book' },
  ],
  Learn: [
    { label: 'The Academy', to: '/academy' },
    { label: 'Verify a certificate', to: '/verify/lookup' },
    { label: 'Careers', to: '/careers' },
    { label: 'Apprenticeships', to: '/careers/apprenticeship' },
  ],
  Help: [
    { label: 'About us', to: '/about' },
    { label: 'FAQ', to: '/faq' },
    { label: 'Contact', to: '/contact' },
    { label: 'Journal', to: '/blog' },
  ],
};
