// name, material, colourFamily, hex, pattern, pricePerYard (₦), stock (yards), origin
const rows = [
  ['Ivory Swiss Voile', 'voile', 'white', '#F4F0E6', 'plain', 12000, 140, 'Switzerland'],
  ['Midnight Shadda', 'shadda', 'blue', '#1C2541', 'damask', 15000, 85, 'Kano market'],
  ['Olive Shadda', 'shadda', 'green', '#5B6236', 'damask', 15000, 60, 'Kano market'],
  ['Champagne Austrian Brocade', 'brocade', 'gold', '#D8C59A', 'damask', 38000, 40, 'Austria'],
  ['Wine Austrian Brocade', 'brocade', 'red', '#6D1F2C', 'damask', 38000, 8, 'Austria'],
  ['Sky Cashmere Blend', 'cashmere', 'blue', '#A9C3D9', 'plain', 22000, 55, 'Italy'],
  ['Charcoal Super 120s Wool', 'wool', 'grey', '#3A3B3C', 'plain', 30000, 70, 'Italy'],
  ['Navy Pinstripe Wool', 'wool', 'blue', '#1F2A44', 'stripe', 32000, 45, 'England'],
  ['Sand Linen', 'linen', 'beige', '#D9C7A5', 'plain', 14000, 90, 'Portugal'],
  ['White Cotton Poplin', 'cotton', 'white', '#FBFBF8', 'plain', 7000, 200, 'Egypt'],
  ['Blue Gingham Cotton', 'cotton', 'blue', '#8FB3D9', 'check', 7500, 120, 'India'],
  ['Emerald Atiku', 'atiku', 'green', '#1F5A43', 'plain', 9000, 150, 'Kano market'],
  ['Chocolate Atiku', 'atiku', 'brown', '#4A3326', 'plain', 9000, 6, 'Kano market'],
  ['Ash Kampala', 'kampala', 'grey', '#9A9A93', 'tie-dye', 6500, 75, 'Abeokuta'],
  ['Indigo Adire', 'adire', 'blue', '#2B3A67', 'resist-dye', 8000, 64, 'Kano dye pits'],
  ['Sunburst Atampa', 'wax print', 'orange', '#D9822B', 'print', 5500, 180, 'Ghana'],
  ['Ivory French Lace', 'lace', 'white', '#EFE8DA', 'lace', 45000, 30, 'France'],
  ['Blush Beaded Lace', 'lace', 'pink', '#E7C3BC', 'beaded lace', 65000, 12, 'France'],
  ['Black Crepe', 'crepe', 'black', '#151515', 'plain', 11000, 95, 'Korea'],
  ['Gold Silk Satin', 'satin', 'gold', '#C9A45C', 'plain', 18000, 50, 'China'],
];

const drawn = rows.map(([name, material, colourFamily, hex, pattern, pricePerYard, stock, origin]) => ({
  name,
  material,
  colourFamily,
  hex,
  pattern,
  pricePerYard,
  stock,
  origin,
  lowStockAt: 10,
  description: `${name}: ${pattern === 'plain' ? 'a clean, solid' : `a ${pattern}`} ${material} sourced from ${origin}.`,
}));

/*
 * Shadda photographed on the roll. Each has a close-up cut from its photo as the swatch
 * (what customers see on every chip and in the design sketch) and the full roll as its
 * photo. The files live in client/public/media/fabrics, so the website serves them.
 * The hex is the cloth's average colour, for the colour filter and thread matching.
 * Prices and stock are starting values: set the real ones in Admin → Fabrics.
 */
const photo = (slug, name, alt) => ({
  swatch: { url: `/media/fabrics/${slug}-swatch.jpg`, alt: `${name}, close up` },
  images: [{ url: `/media/fabrics/${slug}.jpg`, alt }],
});
const photographed = [
  ['Blush Shadda', 'blush-shadda', 'pink', '#CCA2A1', 'damask', 'a soft blush with a small woven triangle motif'],
  ['Champagne Shadda', 'champagne-shadda', 'gold', '#AE8C7C', 'damask', 'a warm champagne with a linked-oval motif'],
  ['Silver Shadda', 'silver-shadda', 'grey', '#ABA9BE', 'damask', 'a cool silver-grey with a small woven triangle motif'],
  ['Sky Shadda', 'sky-shadda', 'blue', '#8192C1', 'damask', 'a periwinkle sky blue with a linked-oval motif'],
  ['Lilac Check Shadda', 'lilac-check-shadda', 'purple', '#9B859A', 'check', 'a dusty lilac woven in a fine broken check'],
].map(([name, slug, colourFamily, hex, pattern, look]) => ({
  name,
  material: 'shadda',
  colourFamily,
  hex,
  pattern,
  pricePerYard: 15000,
  stock: 40,
  lowStockAt: 10,
  description: `Polished shadda damask in ${look}. The jacquard weave catches the light as you move, and the finish holds its shine and colour.`,
  ...photo(slug, name, `A roll of ${name} with a fold turned back to show the weave`),
}));

export const fabrics = [...drawn, ...photographed];
