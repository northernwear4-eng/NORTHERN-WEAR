/**
 * Who sees which dashboard. One account can hold several roles:
 *   - the team (admin, staff, tutor) work in the admin console, /admin
 *   - customers, students and applicants have their own account, /account
 * An owner who also shops (admin + customer) can use both; everyone else
 * sees only their own.
 */
export const TEAM_ROLES = ['admin', 'staff', 'tutor'];
export const MEMBER_ROLES = ['customer', 'student', 'applicant'];

const has = (user, roles) => !!user?.roles?.some((r) => roles.includes(r));

export const isTeam = (user) => has(user, TEAM_ROLES);
export const isMember = (user) => has(user, MEMBER_ROLES);

/** Where someone lands after signing in, or when they open a page that isn't theirs. */
export function dashboardFor(user) {
  return isTeam(user) ? '/admin' : '/account';
}

/**
 * Whether the account shows the shop: orders, measurements, wishlist, try-ons. Everyone signs up
 * as a customer, so for someone who came to apply for a job that would be an empty shop. They get a
 * careers dashboard until they actually shop (`hasShopped` comes from the server).
 */
export const showsShop = (user) => !!user && (!!user.hasShopped || !has(user, ['applicant']));

/** Applied for a job and never shopped: the account is about their applications. */
export const isCareersOnly = (user) => has(user, ['applicant']) && !showsShop(user);

/** A short name for that dashboard, for menus. */
export function dashboardLabel(user) {
  if (!isTeam(user)) return 'My account';
  return has(user, ['admin']) ? 'Admin dashboard' : has(user, ['tutor']) ? 'Tutor dashboard' : 'Team dashboard';
}
