/**
 * The admin desk, shared by everyone who works here: one search box and the
 * notifications bell. What each person sees follows their roles:
 *   admin  everything
 *   staff  orders, customers, bookings, reviews
 *   tutor  their own students and the work waiting to be graded
 */
import { APPOINTMENT_TYPE_LABELS, CUSTOMER_APPOINTMENT_TYPES, ORDER_STATUS_LABELS, APPLICATION_STATUS_LABELS, CONTACT_TOPIC_LABELS, GARMENT_LABELS } from '@northwear/shared/constants';
import { Order, User, Staff, Application, Certificate, Enrollment, Cohort, Appointment, Review, Submission, Fabric, ContactMessage, StyleRequest } from '../models/index.js';
import { ok } from '../utils/respond.js';
import { escapeRegex } from '../utils/paginate.js';

const naira = (n) => `₦${Math.round(n || 0).toLocaleString('en-NG')}`;
const has = (user, ...roles) => user.roles?.some((r) => roles.includes(r));
const timeFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });
const dueFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' });

/** Cohorts a tutor teaches (admins: null, meaning all). */
async function tutorCohorts(user) {
  if (has(user, 'admin')) return null;
  return (await Cohort.find({ tutors: user._id }, '_id').lean()).map((c) => c._id);
}

/* ───────────────────────── Search ───────────────────────── */

export async function search(req, res) {
  const q = req.query.q;
  const rx = new RegExp(escapeRegex(q), 'i');
  const digits = q.replace(/\D/g, '');
  const user = req.user;
  const groups = [];
  const jobs = [];

  if (has(user, 'admin', 'staff')) {
    jobs.push(
      (async () => {
        const or = [{ orderNo: rx }, { 'contact.name': rx }, { 'contact.email': rx }];
        if (digits.length >= 3) or.push({ orderNo: new RegExp(`${digits}$`) }, { 'contact.phone': new RegExp(digits) });
        const items = await Order.find({ $or: or }, 'orderNo contact status total createdAt').sort({ createdAt: -1 }).limit(5).lean();
        groups.push({
          key: 'orders',
          label: 'Orders',
          items: items.map((o) => ({ id: String(o._id), title: `${o.orderNo} · ${o.contact?.name || 'Customer'}`, subtitle: `${ORDER_STATUS_LABELS[o.status] || o.status} · ${naira(o.total)}`, to: `/admin/orders/${o._id}` })),
        });
      })(),
      (async () => {
        const or = [{ name: rx }, { email: rx }];
        if (digits.length >= 4) or.push({ phone: new RegExp(digits) });
        const items = await User.find({ $or: or, roles: 'customer' }, 'name email phone').sort({ createdAt: -1 }).limit(5).lean();
        groups.push({
          key: 'customers',
          label: 'Customers',
          items: items.map((u) => ({ id: String(u._id), title: u.name, subtitle: [u.email, u.phone].filter(Boolean).join(' · '), to: `/admin/customers?open=${u._id}` })),
        });
      })()
    );
  }

  if (has(user, 'admin', 'tutor')) {
    jobs.push(
      (async () => {
        const cohorts = await tutorCohorts(user);
        const filter = { $or: [{ 'details.name': rx }, { 'details.email': rx }], status: { $ne: 'pending_payment' }, ...(cohorts ? { cohort: { $in: cohorts } } : {}) };
        const items = await Enrollment.find(filter, 'details cohort status').populate({ path: 'cohort', select: 'name programme', populate: { path: 'programme', select: 'title' } }).limit(5).lean();
        groups.push({
          key: 'students',
          label: 'Students',
          items: items.map((e) => ({ id: String(e._id), title: e.details?.name || 'Student', subtitle: [e.cohort?.programme?.title, e.cohort?.name].filter(Boolean).join(' · '), to: `/admin/cohorts/${e.cohort?._id}` })),
        });
      })()
    );
  }

  if (has(user, 'admin')) {
    jobs.push(
      (async () => {
        const items = await Application.find({ $or: [{ 'details.name': rx }, { 'details.email': rx }] }, 'details status job').populate('job', 'title').sort({ createdAt: -1 }).limit(5).lean();
        groups.push({
          key: 'applicants',
          label: 'Applicants',
          items: items.map((a) => ({ id: String(a._id), title: a.details?.name || 'Applicant', subtitle: `${a.job?.title || 'Talent pool'} · ${APPLICATION_STATUS_LABELS[a.status] || a.status}`, to: `/admin/applicants?applicant=${a._id}` })),
        });
      })(),
      (async () => {
        const items = await Certificate.find({ $or: [{ certNo: rx }, { 'snapshot.name': rx }] }, 'certNo snapshot status').sort({ issuedAt: -1 }).limit(5).lean();
        groups.push({
          key: 'certificates',
          label: 'Certificates',
          items: items.map((c) => ({ id: String(c._id), title: `${c.certNo} · ${c.snapshot?.name || ''}`.trim(), subtitle: `${c.snapshot?.programme || ''}${c.status === 'revoked' ? ' · Revoked' : ''}`, to: `/admin/certificates?q=${encodeURIComponent(c.certNo)}` })),
        });
      })()
    );
  }

  await Promise.all(jobs);
  const order = ['orders', 'customers', 'students', 'applicants', 'certificates'];
  groups.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  return ok(res, { q, groups: groups.filter((g) => g.items.length), total: groups.reduce((s, g) => s + g.items.length, 0) });
}

/* ───────────────────────── Notifications ───────────────────────── */

const WINDOW_DAYS = 14;

/**
 * Built from what has happened recently rather than stored, so there is
 * nothing to keep in sync: a new order, booking or application simply shows up.
 */
export async function notifications(req, res) {
  const user = req.user;
  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000);
  const items = [];
  const push = (list) => items.push(...list);
  const jobs = [];

  if (has(user, 'admin', 'staff')) {
    jobs.push(
      Order.find({ createdAt: { $gte: since } }, 'orderNo contact total createdAt').sort({ createdAt: -1 }).limit(15).lean().then((list) =>
        push(list.map((o) => ({ id: `order-${o._id}`, kind: 'order', title: `New order ${o.orderNo}`, body: `${o.contact?.name || 'A customer'} · ${naira(o.total)}`, at: o.createdAt, to: `/admin/orders/${o._id}` })))
      ),
      Appointment.find({ createdAt: { $gte: since }, type: { $in: CUSTOMER_APPOINTMENT_TYPES.values }, status: { $in: ['pending', 'confirmed'] } }, 'type start user guestContact createdAt')
        .populate('user', 'name')
        .sort({ createdAt: -1 })
        .limit(15)
        .lean()
        .then((list) =>
          push(list.map((a) => ({ id: `booking-${a._id}`, kind: 'booking', title: `${APPOINTMENT_TYPE_LABELS[a.type]} booked`, body: `${a.user?.name || a.guestContact?.name || 'A guest'} · ${timeFmt.format(a.start)}`, at: a.createdAt, to: '/admin/appointments' })))
        ),
      // Work given to (or taken from) this person, by someone else.
      (async () => {
        const me = await Staff.findOne({ user: user._id }, '_id').lean();
        if (!me) return;
        const list = await Order.find({ activity: { $elemMatch: { staff: me._id, at: { $gte: since } } } }, 'orderNo contact status dueDate activity')
          .populate('activity.by', 'name')
          .sort({ updatedAt: -1 })
          .limit(20)
          .lean();
        for (const o of list) {
          o.activity
            .filter((a) => ['assigned', 'unassigned'].includes(a.type) && String(a.staff) === String(me._id) && a.at >= since && String(a.by?._id) !== String(user._id))
            .forEach((a) =>
              items.push(
                a.type === 'assigned'
                  ? { id: `assigned-${o._id}-${a.at.getTime()}`, kind: 'assignment', title: `${o.orderNo} is yours`, body: `From ${a.by?.name || 'the workshop'} · ${o.contact?.name || 'Customer'}${o.dueDate ? ` · due ${dueFmt.format(o.dueDate)}` : ''}`, at: a.at, to: `/admin/orders/${o._id}` }
                  : { id: `unassigned-${o._id}-${a.at.getTime()}`, kind: 'assignment', title: `You're off ${o.orderNo}`, body: `${a.by?.name || 'The workshop'} moved it to someone else`, at: a.at, to: `/admin/orders/${o._id}` }
              )
            );
        }
      })(),
      // Customers' own designs waiting for a price.
      StyleRequest.find({ createdAt: { $gte: since }, status: 'new' }, 'category user fabric createdAt').populate('user', 'name').populate('fabric', 'name').sort({ createdAt: -1 }).limit(10).lean().then((list) =>
        push(list.map((r) => ({ id: `style-request-${r._id}`, kind: 'style', title: `${r.user?.name || 'A customer'} wants their own design made`, body: `${GARMENT_LABELS[r.category] || 'Garment'} in ${r.fabric?.name || 'one of our fabrics'} · needs a price`, at: r.createdAt, to: `/admin/your-styles?request=${r._id}` })))
      ),
      Review.find({ createdAt: { $gte: since }, approved: false }, 'rating createdAt user').populate('user', 'name').sort({ createdAt: -1 }).limit(10).lean().then((list) =>
        push(list.map((r) => ({ id: `review-${r._id}`, kind: 'review', title: `New ${r.rating}-star review to read`, body: r.user?.name ? `From ${r.user.name}` : 'Waiting for approval', at: r.createdAt, to: '/admin/reviews' })))
      )
    );
  }

  if (has(user, 'admin')) {
    jobs.push(
      Application.find({ createdAt: { $gte: since } }, 'details job verifiedGraduate createdAt').populate('job', 'title').sort({ createdAt: -1 }).limit(15).lean().then((list) =>
        push(list.map((a) => ({ id: `application-${a._id}`, kind: 'application', title: `${a.details?.name || 'Someone'} applied`, body: `${a.job?.title || 'Talent pool'}${a.verifiedGraduate ? ' · Verified Graduate' : ''}`, at: a.createdAt, to: `/admin/applicants?applicant=${a._id}` })))
      ),
      ContactMessage.find({ createdAt: { $gte: since }, status: 'new' }, 'name topic createdAt').sort({ createdAt: -1 }).limit(10).lean().then((list) =>
        push(list.map((m) => ({ id: `message-${m._id}`, kind: 'message', title: `Message from ${m.name}`, body: CONTACT_TOPIC_LABELS[m.topic] || 'Contact form', at: m.createdAt, to: `/admin/content?tab=messages&message=${m._id}` })))
      ),
      Fabric.find({ $expr: { $lte: ['$stock', '$lowStockAt'] }, published: true }, 'name stock updatedAt').limit(10).lean().then((list) =>
        push(list.map((f) => ({ id: `stock-${f._id}-${f.stock}`, kind: 'stock', title: `${f.name} is running low`, body: f.stock > 0 ? `${f.stock} yards left` : 'Out of stock', at: f.updatedAt, to: '/admin/fabrics' })))
      )
    );
  }

  if (has(user, 'admin', 'tutor')) {
    jobs.push(
      (async () => {
        const cohorts = await tutorCohorts(user);
        const enrolFilter = cohorts ? { enrollment: { $in: (await Enrollment.find({ cohort: { $in: cohorts } }, '_id').lean()).map((e) => e._id) } } : {};
        const list = await Submission.find({ status: 'submitted', submittedAt: { $gte: since }, ...enrolFilter }, 'submittedAt enrollment assignment')
          .populate('enrollment', 'details')
          .populate('assignment', 'title')
          .sort({ submittedAt: -1 })
          .limit(15)
          .lean();
        push(list.map((s) => ({ id: `submission-${s._id}`, kind: 'submission', title: 'Work to grade', body: `${s.enrollment?.details?.name || 'A student'} · ${s.assignment?.title || 'Assignment'}`, at: s.submittedAt, to: `/admin/grading?submission=${s._id}` })));
      })()
    );
  }

  await Promise.all(jobs);
  items.sort((a, b) => new Date(b.at) - new Date(a.at));
  const seen = user.notificationsSeenAt ? new Date(user.notificationsSeenAt) : new Date(0);
  const list = items.slice(0, 30).map((n) => ({ ...n, unread: new Date(n.at) > seen }));
  return ok(res, { items: list, unread: list.filter((n) => n.unread).length, seenAt: user.notificationsSeenAt || null });
}

export async function markSeen(req, res) {
  const at = new Date();
  await User.updateOne({ _id: req.user._id }, { $set: { notificationsSeenAt: at } });
  return ok(res, { seenAt: at });
}
