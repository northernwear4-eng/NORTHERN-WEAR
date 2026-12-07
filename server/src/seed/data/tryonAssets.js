/**
 * Garment images for AI try-on: one clean, front-facing product photo per
 * style (demo photography from Unsplash). In production the team photographs
 * each garment flat or on a hanger against a plain wall: see the checklist in
 * Admin → Try-on assets.
 */
const u = (id) => `https://images.unsplash.com/${id}`;

export const tryOnAssets = {
  'Kano Babban Riga': { url: u('photo-1555885424-fcb5134e4bee'), category: 'full' },
  'Classic Jalabiya Kaftan': { url: u('photo-1555885424-fcb5134e4bee'), category: 'full' },
  'Arewa Senator Two-Piece': { url: u('photo-1615206800134-0502d6c65862'), category: 'upper' },
  'Zaria Three-Piece Agbada': { url: u('photo-1555885424-fcb5134e4bee'), category: 'full' },
  'Tailored Two-Piece Suit': { url: u('photo-1667283831517-5b747b3c17c8'), category: 'upper' },
  'Double-Breasted Suit': { url: u('photo-1666146814267-08890bd27194'), category: 'upper' },
  'Everyday Dress Shirt': { url: u('photo-1651761179569-4ba2aa054997'), category: 'upper' },
  'Tailored Trousers': { url: u('photo-1588260663276-cb3abbb60f96'), category: 'lower', extra: [{ url: u('photo-1601679249486-3e2a903f23ee'), fabricIndex: 1 }] },
  'Silk Abaya': { url: u('photo-1644037769815-9e4211b54503'), category: 'full' },
  'Atampa Occasion Gown': { url: u('photo-1666358062946-c05cbbcf5686'), category: 'full', extra: [{ url: u('photo-1544586947-3e09d1a036f1'), fabricIndex: 1 }] },
  'Lace Bridal Kaftan Gown': { url: u('photo-1750178943276-070eb3e6e5da'), category: 'full', extra: [{ url: u('photo-1791483829787-8abad9c229c0'), fabricIndex: 1 }] },
};
