import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { CheckCircle2, ImageOff, ShieldCheck } from 'lucide-react';
import { changePasswordSchema, name, phone } from '@northwear/shared/schemas';
import { userApi, authApi } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { useAuth } from '@/hooks/useAuth';
import { useAuthStore } from '@/stores/authStore';
import { Seo } from '@/components/layout/Seo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Tabs } from '@/components/ui/Tabs';
import { PasswordStrength } from '@/components/auth/PasswordStrength';
import { DeleteAllPhotos } from '@/components/tryon/DeleteAllPhotos';
import s from './account.module.scss';

const profileSchema = z.object({ name, phone: phone.optional().or(z.literal('')) });

function ProfileTab({ user }) {
  const form = useForm({ resolver: zodResolver(profileSchema), mode: 'onTouched', defaultValues: { name: user.name, phone: user.phone || '' } });
  const mutation = useMutation({
    mutationFn: userApi.updateMe,
    onSuccess: ({ user: u }) => {
      useAuthStore.getState().setUser(u);
      form.reset({ name: u.name, phone: u.phone || '' });
      toast.success('Profile saved.');
    },
    onError: (err) => !applyServerErrors(err, form.setError) && toast.error(err.message),
  });

  return (
    <Card>
      <CardHeader title="Profile" description="How we address you and reach you about orders and fittings." />
      <form className={s.form} onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
        <Input label="Full name" autoComplete="name" error={form.formState.errors.name?.message} {...form.register('name')} />
        <Input
          label="Email"
          value={user.email}
          readOnly
          disabled
          suffix={user.emailVerified ? <Badge tone="success" size="sm" icon={<CheckCircle2 />}>Verified</Badge> : <Badge tone="gold" size="sm">Unconfirmed</Badge>}
          hint="Need to change your email? Message us and we'll update it for you."
        />
        <Input label="Phone" type="tel" optional autoComplete="tel" placeholder="0803 123 4567" error={form.formState.errors.phone?.message} {...form.register('phone')} />
        <div className={s.formActions}>
          <Button type="submit" loading={mutation.isPending} disabled={!form.formState.isDirty}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

const passwordForm = changePasswordSchema
  .extend({ confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: "The two passwords don't match" });

function PasswordTab() {
  const form = useForm({ resolver: zodResolver(passwordForm), mode: 'onTouched' });
  const mutation = useMutation({
    mutationFn: ({ currentPassword, newPassword }) => userApi.changePassword({ currentPassword, newPassword }),
    onSuccess: ({ user, accessToken }) => {
      useAuthStore.getState().setSession(user, accessToken);
      form.reset({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password changed. Other devices have been signed out.');
    },
    onError: (err) => !applyServerErrors(err, form.setError) && toast.error(err.message),
  });
  return (
    <Card>
      <CardHeader title="Password" description="Changing it signs you out everywhere else, but keeps you signed in here." />
      <form className={s.form} onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
        <Input label="Current password" type="password" autoComplete="current-password" error={form.formState.errors.currentPassword?.message} {...form.register('currentPassword')} />
        <Input label="New password" type="password" autoComplete="new-password" error={form.formState.errors.newPassword?.message} {...form.register('newPassword')} />
        <PasswordStrength value={form.watch('newPassword')} />
        <Input label="Confirm new password" type="password" autoComplete="new-password" error={form.formState.errors.confirmPassword?.message} {...form.register('confirmPassword')} />
        <div className={s.formActions}>
          <Button type="submit" loading={mutation.isPending}>
            Update password
          </Button>
        </div>
      </form>
    </Card>
  );
}

const PREF_ROWS = [
  ['email', 'orders', 'Order updates by email', 'Confirmation, production stages and delivery.'],
  ['email', 'academy', 'Academy emails', 'Lesson reminders, grades and certificates.'],
  ['email', 'marketing', 'Letters from the workshop', 'New fabrics and collections, once or twice a month.'],
  ['sms', 'orders', 'Order updates by SMS', 'Short messages when your garment moves stage.'],
  ['sms', 'reminders', 'Appointment reminders by SMS', '24 hours and 2 hours before your fitting.'],
  ['whatsapp', 'orders', 'Order updates on WhatsApp', 'Photos from your fitting and delivery updates.'],
];

function NotificationsTab({ user }) {
  const prefs = user.notificationPrefs || {};
  const mutation = useMutation({
    mutationFn: userApi.updateMe,
    // Optimistic: flip the switch at once, roll back if the server says no.
    onMutate: ({ notificationPrefs }) => {
      const previous = useAuthStore.getState().user.notificationPrefs;
      const merged = { ...previous };
      for (const [ch, vals] of Object.entries(notificationPrefs)) merged[ch] = { ...previous[ch], ...vals };
      useAuthStore.getState().setUser({ notificationPrefs: merged });
      return { previous };
    },
    onError: (err, _v, ctx) => {
      useAuthStore.getState().setUser({ notificationPrefs: ctx.previous });
      toast.error(`Couldn't save that change. ${err.message}`);
    },
    onSuccess: () => toast.success('Preferences saved.', { id: 'prefs' }),
  });

  return (
    <Card>
      <CardHeader title="Notifications" description="Choose how we keep in touch. We never send more than we need to." />
      <div className={s.prefs}>
        {PREF_ROWS.map(([ch, key, label, desc]) => (
          <Checkbox
            key={`${ch}.${key}`}
            label={label}
            description={desc}
            checked={!!prefs[ch]?.[key]}
            onChange={(e) => mutation.mutate({ notificationPrefs: { [ch]: { [key]: e.target.checked } } })}
          />
        ))}
      </div>
    </Card>
  );
}

function PrivacyTab() {
  const navigate = useNavigate();
  const signOutAll = useMutation({
    mutationFn: authApi.logoutAll,
    onSuccess: () => {
      useAuthStore.getState().clearSession({ broadcast: true });
      toast.success('Signed out on every device.');
      navigate('/login');
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className={s.stack}>
      <Card>
        <CardHeader title="Try-on photos" description="Photos you upload to the Try-On Studio are private and deleted automatically after 30 days." />
        <div className={s.sessionRow}>
          <ImageOff size={20} aria-hidden="true" />
          <p className={s.muted}>Deletes your uploaded photos, your saved photo and every try-on result immediately. Your orders are not affected.</p>
          <DeleteAllPhotos />
        </div>
      </Card>
      <Card>
        <CardHeader title="Sessions" description="Lost a phone or used a shared computer? Sign out everywhere at once." />
        <div className={s.sessionRow}>
          <ShieldCheck size={20} aria-hidden="true" />
          <p className={s.muted}>This signs you out on every browser and device, including this one.</p>
          <Button variant="destructive" onClick={() => signOutAll.mutate()} loading={signOutAll.isPending}>
            Sign out everywhere
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  return (
    <>
      <Seo title="Settings" noindex />
      <h2 className={s.pageTitle}>Settings</h2>
      <Tabs
        items={[
          { id: 'profile', label: 'Profile', content: <ProfileTab user={user} /> },
          { id: 'password', label: 'Password', content: <PasswordTab /> },
          { id: 'notifications', label: 'Notifications', content: <NotificationsTab user={user} /> },
          { id: 'privacy', label: 'Privacy & data', content: <PrivacyTab /> },
        ]}
      />
    </>
  );
}
