import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRight, Briefcase, CalendarClock, GraduationCap, MailWarning, Package, Ruler, Sparkles } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { authApi, ordersApi, qk } from '@/lib/endpoints';
import { formatDate } from '@/lib/format';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ROLE_LABELS } from '@northwear/shared/constants';
import { isCareersOnly } from '@/lib/dashboards';
import { CareersOverview } from '@/components/careers/CareersOverview';
import s from './account.module.scss';

function VerifyBanner({ careers }) {
  const resend = useMutation({
    mutationFn: authApi.resendVerification,
    onSuccess: () => toast.success('A fresh confirmation link is on its way.'),
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className={s.banner} role="status">
      <MailWarning size={20} aria-hidden="true" />
      <p>
        <strong>Please confirm your email.</strong> We sent you a link so {careers ? 'interview invitations and offers' : 'order updates and receipts'} reach the right inbox.
      </p>
      <Button size="sm" variant="secondary" onClick={() => resend.mutate()} loading={resend.isPending} disabled={resend.isSuccess}>
        {resend.isSuccess ? 'Sent' : 'Resend link'}
      </Button>
    </div>
  );
}

const shortcuts = [
  { to: '/account/orders', icon: Package, title: 'Orders', text: 'Nothing on the bench for you yet. When you order, you can follow every stage here.', cta: 'Browse styles', ctaTo: '/collections' },
  { to: '/account/measurements', icon: Ruler, title: 'Measurements', text: 'Save your measurements once, for yourself and your family, and reorder in a tap.', cta: 'Add measurements', ctaTo: '/account/measurements' },
  { to: '/account/try-ons', icon: Sparkles, title: 'My try-ons', text: 'Looks you try on in the studio will be kept here for 30 days.', cta: 'Open the studio', ctaTo: '/try-on' },
];

/** The fourth card follows who you are here: a student, an applicant, or a customer. */
const LEARNING = { to: '/account/learning', icon: GraduationCap, title: 'Learning', text: 'Your lessons, assignments, grades and fees for every programme you’re enrolled in.', cta: 'Open my courses', ctaTo: '/account/learning' };
const APPLICATIONS = { to: '/account/applications', icon: Briefcase, title: 'Applications', text: 'Follow each job application from the first read to an offer.', cta: 'Track my applications', ctaTo: '/account/applications' };
const APPOINTMENTS = { to: '/account/appointments', icon: CalendarClock, title: 'Appointments', text: 'Fittings and measurement visits you’ve booked, with the time and the tailor.', cta: 'Book a fitting', ctaTo: '/book' };

/** The Orders shortcut speaks to what's actually on the bench (same query as the Orders tab, so it's shared). */
function useOrdersShortcut() {
  const params = { status: 'active', limit: 30 };
  const { data } = useQuery({ queryKey: qk.orders(params), queryFn: () => ordersApi.list(params) });
  const active = data?.data || [];
  if (!active.length) return shortcuts[0];
  const [latest] = active;
  const what = latest.items?.[0];
  return {
    ...shortcuts[0],
    text: `${active.length === 1 ? 'One garment is' : `${active.length} garments are`} on the bench. Latest: ${latest.orderNo}${what ? `, ${what}` : ''}.`,
    cta: active.length === 1 ? 'Follow your order' : 'Follow your orders',
    ctaTo: '/account/orders',
  };
}

/** Someone who applied for a job and hasn't shopped: their account is about the application. */
function CareersAccount({ user }) {
  return (
    <div className={s.stack}>
      <Seo title="My applications" noindex />
      {!user.emailVerified && <VerifyBanner careers />}
      <CareersOverview user={user} />
    </div>
  );
}

export default function OverviewPage() {
  const { user } = useAuth();
  return isCareersOnly(user) ? <CareersAccount user={user} /> : <ShopOverview user={user} />;
}

function ShopOverview({ user }) {
  const { hasRole } = useAuth();
  const ordersCard = useOrdersShortcut();
  const cards = [ordersCard, ...shortcuts.slice(1), hasRole('student') ? LEARNING : hasRole('applicant') ? APPLICATIONS : APPOINTMENTS];
  return (
    <div className={s.stack}>
      <Seo title="My account" noindex />
      {!user.emailVerified && <VerifyBanner />}

      <Card className={s.profileCard}>
        <div>
          <p className={s.label}>Signed in as</p>
          <p className={s.profileName}>{user.name}</p>
          <p className={s.muted}>
            {user.email}
            {user.phone ? ` · ${user.phone}` : ''}
          </p>
        </div>
        <div className={s.profileMeta}>
          <div className={s.roles}>
            {user.roles.map((r) => (
              <Badge key={r} tone={r === 'admin' ? 'gold' : 'neutral'} size="sm">
                {ROLE_LABELS[r]}
              </Badge>
            ))}
          </div>
          <p className={s.muted}>Member since {formatDate(user.createdAt, { month: 'long', year: 'numeric' })}</p>
          <PrefetchLink to="/account/settings" className={s.inlineLink}>
            Edit profile <ArrowRight size={14} aria-hidden="true" />
          </PrefetchLink>
        </div>
      </Card>

      <div className={s.grid}>
        {cards.map(({ to, icon: Icon, title, text, cta, ctaTo }) => (
          <Card key={to} className={s.shortcut}>
            <span className={s.shortcutIcon} aria-hidden="true">
              <Icon size={20} />
            </span>
            <h2 className={s.shortcutTitle}>
              <PrefetchLink to={to}>{title}</PrefetchLink>
            </h2>
            <p className={s.muted}>{text}</p>
            <Button to={ctaTo} variant="link" iconRight={<ArrowRight />}>
              {cta}
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}
