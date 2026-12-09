import { SETTING_DEFAULTS, SETTING_DESCRIPTIONS } from '../../services/siteSettings.js';

// Sample testimonials for development. Replace them with real customer words before launch.
export const testimonials = [
  { name: 'Aminu D.', context: 'Groom, Kano', quote: 'They made my babban riga and nine matching kaftans for my friends. Every single one fit on the first try.', order: 1 },
  { name: 'Fatima S.', context: 'Bride, Kaduna', quote: 'I tried my gown on in the app before I even came in. By the final fitting it was exactly what I had pictured.', order: 2 },
  { name: 'Ibrahim K.', context: 'Graduate, Foundations of Tailoring', quote: 'Eight weeks ago I could not thread a machine. Now I am sewing kaftans for my whole family.', order: 3 },
  { name: 'Hadiza M.', context: 'Graduate, Kaftan & Babban Riga Masterclass', quote: 'I had sewn for years but never drafted a grand robe properly. Malam Sani made me redo my yoke three times. Now my customers ask for me by name.', order: 4 },
  { name: 'Yakubu T.', context: 'Graduate, Foundations of Tailoring', quote: 'I paid in two parts, which made it possible. Three months after the course I opened a small shop in Sabon Gari.', order: 5 },
];

export const faqs = [
  { topic: 'orders', question: 'How long does a garment take?', answer: 'Most kaftans and senators take 10 to 14 days. Babban riga, suits and bridal take 4 to 6 weeks because of the hand finishing and fittings.' },
  { topic: 'orders', question: 'Can I bring my own fabric?', answer: 'Yes. When you customise a style, choose “Bring your own fabric”: you pay only for the making. Bring the cloth to the workshop or send it by courier with your order number, and we check it is enough for the style before we cut.' },
  { topic: 'measurements', question: 'What if I can’t measure myself?', answer: 'Book a measurement visit at the workshop, or a home visit within Kano, and we will do it for you.' },
  { topic: 'try-on', question: 'Is the AI try-on accurate?', answer: 'It shows how a style and fabric look on you. The fit always comes from your measurements and your fittings with us.' },
  { topic: 'payments', question: 'Can I pay a deposit?', answer: 'Yes. Pay 50% to start and the balance when your garment is ready.' },
  { topic: 'delivery', question: 'Do you deliver outside Kano?', answer: 'We deliver across Nigeria. Abuja and Kaduna usually arrive in two working days.' },
];

export const settings = [
  { key: 'business', value: SETTING_DEFAULTS.business, description: SETTING_DESCRIPTIONS.business },
  { key: 'hours', value: [{ day: 1, open: '09:00', close: '18:00' }, { day: 2, open: '09:00', close: '18:00' }, { day: 3, open: '09:00', close: '18:00' }, { day: 4, open: '09:00', close: '18:00' }, { day: 5, open: '14:30', close: '18:00' }, { day: 6, open: '10:00', close: '16:00' }], description: 'Opening hours (day 0 = Sunday)' },
  { key: 'tryon.quota', value: { guestPerDay: 2, userPerDay: 10 }, description: 'Daily AI try-on limits' },
  { key: 'tryon.retentionDays', value: 30, description: 'Days before try-on photos are deleted' },
  { key: 'tryon.credits', value: SETTING_DEFAULTS['tryon.credits'], description: SETTING_DESCRIPTIONS['tryon.credits'] },
  { key: 'home', value: SETTING_DEFAULTS.home, description: SETTING_DESCRIPTIONS.home },
  { key: 'orders.depositPct', value: 50, description: 'Deposit percentage for the deposit payment plan' },
  { key: 'orders.delivery', value: { homeState: 'Kano', local: 2500, nationwide: 6500, freeOver: 350000 }, description: 'Delivery fees in naira: within the home state, elsewhere in Nigeria, and the free-delivery threshold' },
  { key: 'academy', value: { directorName: 'Hauwa Abdullahi', directorTitle: 'Director, North Wear Academy' }, description: 'Name and title printed on academy certificates' },
];
