import { User, Style, Fabric, Programme, Cohort, Job, Application, Order, NewsletterSubscriber, toPublicUser } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { paginate, escapeRegex } from '../utils/paginate.js';

/** Headline numbers for the dashboard. Phase 6 adds revenue and conversion charts. */
export async function stats(_req, res) {
  const [usersByRole, styles, fabrics, lowStock, programmes, openCohorts, openJobs, applications, orders, subscribers, newApplications, toReview] =
    await Promise.all([
      User.aggregate([{ $unwind: '$roles' }, { $group: { _id: '$roles', count: { $sum: 1 } } }]),
      Style.countDocuments({ published: true }),
      Fabric.countDocuments({ published: true }),
      Fabric.countDocuments({ $expr: { $lte: ['$stock', '$lowStockAt'] } }),
      Programme.countDocuments({ published: true }),
      Cohort.countDocuments({ status: 'open' }),
      Job.countDocuments({ open: true }),
      Application.countDocuments({}),
      Order.countDocuments({ status: { $nin: ['delivered', 'cancelled'] } }),
      NewsletterSubscriber.countDocuments({ unsubscribedAt: null }),
      Application.countDocuments({ createdAt: { $gte: new Date(Date.now() - 7 * 86_400_000) } }),
      Application.countDocuments({ status: 'applied' }),
    ]);

  const roles = Object.fromEntries(usersByRole.map((r) => [r._id, r.count]));
  return ok(res, {
    users: { total: await User.countDocuments({}), roles },
    catalogue: { styles, fabrics, lowStock },
    academy: { programmes, openCohorts },
    careers: { openJobs, applications, newThisWeek: newApplications, toReview },
    orders: { open: orders },
    newsletter: { subscribers },
  });
}

export async function listUsers(req, res) {
  const { page, limit, sort, q, role } = req.query;
  const filter = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  if (role) filter.roles = role;
  const { items, meta } = await paginate(User, {
    filter,
    page,
    limit,
    sort,
    sortable: ['name', 'email', 'createdAt', 'lastLoginAt'],
  });
  return ok(res, items.map((u) => ({ ...toPublicUser(u), lastLoginAt: u.lastLoginAt || null })), meta);
}

export async function updateUserRoles(req, res) {
  const target = await User.findById(req.params.id);
  if (!target) throw AppError.notFound('User not found.');
  const roles = [...new Set(req.body.roles)];
  if (String(target._id) === String(req.user._id) && !roles.includes('admin')) {
    throw AppError.badRequest("You can't remove your own admin role.", { roles: "You can't remove your own admin role." });
  }
  target.roles = roles;
  await target.save();
  return ok(res, toPublicUser(target));
}
