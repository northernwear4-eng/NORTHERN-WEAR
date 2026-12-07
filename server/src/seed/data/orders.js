/**
 * Demo commerce data: measurement profiles, orders spread across the
 * production stages (so the Kanban has something on it), payments,
 * appointments and a few approved reviews.
 */
import { computeStylePrice, defaultSelections, selectionLabels } from '@northwear/shared/pricing';
import { ORDER_STAGES } from '@northwear/shared/constants';
import * as M from '../../models/index.js';

const DAY = 86_400_000;
const ago = (days, hour = 11) => {
  const d = new Date(Date.now() - days * DAY);
  d.setUTCHours(hour - 1, 0, 0, 0);
  return d;
};

export const profiles = {
  amina: [
    { label: 'Me', gender: 'women', unit: 'cm', values: { neck: 34, chest: 92, waist: 76, hips: 102, shoulder: 39, sleeve: 58, bicep: 29, wrist: 15.5, kaftanLength: 140, trouserLength: 100, inseam: 76, capSize: 55 } },
  ],
  ibrahim: [
    { label: 'Me', gender: 'men', unit: 'cm', values: { neck: 41, chest: 104, waist: 92, hips: 104, shoulder: 47, sleeve: 64, bicep: 34, wrist: 18, shirtLength: 78, kaftanLength: 142, agbadaLength: 150, trouserLength: 104, inseam: 80, thigh: 60, knee: 42, ankle: 38, capSize: 58 } },
    { label: 'Abba (son, 9)', gender: 'boys', unit: 'in', values: { chest: 27, waist: 24, shoulder: 12.5, sleeve: 19, kaftanLength: 40, trouserLength: 31, capSize: 20.5 } },
  ],
  zainab: [{ label: 'Me', gender: 'women', unit: 'in', values: { chest: 36, waist: 30, hips: 41, shoulder: 15, sleeve: 23, kaftanLength: 56 } }],
};

/** [customer, style name, stage, days ago placed, plan] */
const plan = [
  ['ibrahim', 'Kano Babban Riga', 'sewing', 9, 'deposit'],
  ['ibrahim', 'Little Sarki Kaftan Set', 'cutting', 5, 'full'],
  ['amina', 'Silk Abaya', 'fitting', 12, 'full'],
  ['amina', 'Atampa Occasion Gown', 'ready', 18, 'deposit'],
  ['zainab', 'Lace Bridal Kaftan Gown', 'awaiting_measurements', 2, 'deposit'],
  ['ibrahim', 'Arewa Senator Two-Piece', 'delivered', 40, 'full'],
  ['amina', 'Classic Jalabiya Kaftan', 'delivered', 55, 'full'],
  ['zainab', 'Everyday Dress Shirt', 'received', 1, 'full'],
  ['ibrahim', 'Tailored Two-Piece Suit', 'confirmed', 3, 'deposit'],
  ['amina', 'Zaria Three-Piece Agbada', 'finishing', 16, 'full'],
];

const NOTES = {
  confirmed: 'Fabric reserved and pattern drafted from your measurements.',
  cutting: 'Cut today. The fabric has a lovely hand.',
  sewing: 'Embroidery on the chest panel is under way.',
  fitting: 'Ready for your fitting. Book a time that suits you.',
  finishing: 'Buttons on, final press tomorrow.',
  ready: 'Pressed, packed and waiting for you.',
  delivered: 'Collected. Thank you!',
};

export async function seedCommerce({ users, styleByName, staffDocs }) {
  const profileDocs = {};
  for (const [key, list] of Object.entries(profiles)) {
    profileDocs[key] = await M.MeasurementProfile.insertMany(list.map((p, i) => ({ ...p, user: users[key]._id, isDefault: i === 0, source: 'self' })));
  }

  let seq = 10000;
  const orders = [];
  for (const [who, styleName, stage, daysAgo, payPlan] of plan) {
    const style = styleByName[styleName];
    if (!style) continue;
    const user = users[who];
    const fabric = await M.Fabric.findById(style.allowedFabrics[0], 'name').lean();
    const selections = defaultSelections(style);
    const unit = computeStylePrice(style, selections);
    const profile = stage === 'awaiting_measurements' ? null : profileDocs[who][styleName.startsWith('Little') ? 1 : 0];
    const total = unit;
    const deposit = Math.ceil(total / 2 / 100) * 100;
    const paidUpfront = payPlan === 'deposit' ? deposit : total;
    const placed = ago(daysAgo);
    const finished = stage === 'delivered';
    const amountPaid = finished ? total : paidUpfront;

    // Timeline up to the current stage, spaced through the days since ordering.
    const reached = stage === 'awaiting_measurements' ? ['awaiting_measurements'] : ORDER_STAGES.slice(0, ORDER_STAGES.indexOf(stage) + 1);
    const timeline = reached.map((s, i) => ({
      status: s,
      at: new Date(placed.getTime() + (i * daysAgo * DAY) / Math.max(1, reached.length)),
      note: i === 0 ? `Order placed. ₦${paidUpfront.toLocaleString('en-NG')} paid${payPlan === 'deposit' ? ' as a deposit' : ''}.` : NOTES[s],
      by: i === 0 ? undefined : staffDocs[2].user,
    }));
    if (finished && payPlan === 'deposit') timeline.splice(-1, 0, { status: 'ready', at: new Date(Date.now() - 2 * DAY), note: 'Balance paid at the counter.' });

    seq += 1;
    const ref = `NW_SEED_${seq}`;
    orders.push({
      doc: {
        orderNo: `NW-${seq}`,
        user: user._id,
        items: [
          {
            style: style._id,
            styleName: style.name,
            styleImage: style.images?.[0]?.url,
            fabric: fabric?._id,
            fabricName: fabric?.name,
            selections,
            selectionLabels: selectionLabels(style, selections),
            measurementProfile: profile?._id,
            measurementsSnapshot: profile ? { id: String(profile._id), label: profile.label, unit: profile.unit, gender: profile.gender, values: profile.values } : null,
            measurementMode: profile ? 'profile' : 'later',
            qty: 1,
            unitPrice: unit,
            lineTotal: unit,
            turnaroundDays: style.turnaroundDays,
          },
        ],
        subtotal: total,
        total,
        paymentPlan: payPlan,
        amountPaid,
        balanceDue: total - amountPaid,
        status: stage,
        timeline,
        assignedStaff: stage === 'received' || stage === 'awaiting_measurements' ? [] : [staffDocs[1]._id],
        contact: { name: user.name, email: user.email, phone: user.phone || '+2348000000001' },
        delivery: { method: 'pickup' },
        dueDate: new Date(placed.getTime() + (style.turnaroundDays || 14) * DAY),
        paymentRef: ref,
        paymentRefs: [ref],
        reviewRequestedAt: finished ? ago(2) : undefined,
        createdAt: placed,
      },
      payment: { user: user._id, ref, provider: 'mock', purpose: 'order', amount: paidUpfront, status: 'success', paidAt: placed, metadata: { kind: 'order', orderNo: `NW-${seq}`, fulfilledAt: placed }, createdAt: placed },
    });
  }
  const orderDocs = await M.Order.insertMany(orders.map((o) => o.doc));
  await M.Payment.insertMany(orders.map((o, i) => ({ ...o.payment, targetId: orderDocs[i]._id })));
  await M.Counter.create({ _id: 'order', seq });

  // Reviews on the delivered orders, approved so the style pages show them.
  const delivered = orderDocs.filter((o) => o.status === 'delivered');
  const texts = [
    [5, 'The cut across the shoulders is perfect and the embroidery is even finer in person. Wore it to a wedding in Zaria and was asked three times who made it.'],
    [5, 'Light enough for Kano afternoons and it still looks pressed by evening. The fitting session made all the difference.'],
  ];
  await M.Review.insertMany(
    delivered.map((o, i) => ({ user: o.user, order: o._id, style: o.items[0].style, rating: texts[i % 2][0], text: texts[i % 2][1], approved: true, createdAt: ago(1 + i) }))
  );

  // A fitting for the order at the fitting stage, and a consultation tomorrow.
  const fittingOrder = orderDocs.find((o) => o.status === 'fitting');
  const tomorrow = new Date(Date.now() + DAY);
  const atKano = (d, h, m = 0) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h - 1, m));
  const nextWeekday = (d) => {
    const x = new Date(d);
    while (![1, 2, 3, 4].includes(x.getUTCDay())) x.setTime(x.getTime() + DAY);
    return x;
  };
  const day1 = nextWeekday(tomorrow);
  const appts = [
    { type: 'fitting', start: atKano(day1, 11), user: fittingOrder?.user, order: fittingOrder?._id, staff: staffDocs[0]._id },
    { type: 'consultation', start: atKano(day1, 14), guestContact: { name: 'Musa Danjuma', phone: '+2348091112233' }, staff: staffDocs[2]._id, notes: 'Groom, wedding in March. Wants to see agbada fabrics.' },
  ];
  for (const a of appts) {
    const minutes = a.type === 'consultation' ? 45 : 30;
    const doc = await M.Appointment.create({ ...a, end: new Date(a.start.getTime() + minutes * 60_000), status: 'confirmed', location: 'North Wear Workshop, Kano' });
    if (a.order) await M.Order.updateOne({ _id: a.order }, { appointment: doc._id });
  }

  return { orders: orderDocs.length, profiles: Object.values(profileDocs).flat().length, reviews: delivered.length };
}
