import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useController, useFieldArray, useFormContext } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { Info, Plus, Sparkles, Trash2 } from 'lucide-react';
import { WEEKDAYS } from '@northwear/shared/constants';
import { formatNaira } from '@/lib/format';
import { tryOnApi } from '@/lib/endpoints';
import { Seo } from '@/components/layout/Seo';
import { Button, Checkbox, EmptyState, IconButton, Input, Skeleton, Tabs } from '@/components/ui';
import { SettingCard, err, useSettings } from './shared';
import a from '../admin.module.scss';
import s from './site.module.scss';

const EmailPreviews = lazy(() => import('./EmailPreviews'));

const TABS = [
  ['business', 'Business'],
  ['hours', 'Opening hours'],
  ['tryon', 'Try-on'],
  ['orders', 'Orders & delivery'],
  ['academy', 'Academy'],
  ['emails', 'Emails'],
];

/* ── Business ── */
function BusinessFields() {
  const { register, formState } = useFormContext();
  const e = formState.errors;
  const f = (name, label, props = {}) => <Input label={label} error={err(e, `value.${name}`)} {...props} {...register(`value.${name}`)} />;
  return (
    <>
      <div className={s.grid2}>
        {f('name', 'Business name')}
        {f('city', 'City')}
      </div>
      {f('address', 'Street address', { hint: 'Shown in the footer, on the contact page and in booking emails.' })}
      <div className={s.grid2}>
        {f('phone', 'Phone', { type: 'tel' })}
        {f('whatsapp', 'WhatsApp number', { hint: 'With the country code, e.g. 2348031234567', inputMode: 'numeric' })}
      </div>
      <div className={s.grid2}>
        {f('email', 'Email', { type: 'email', hint: 'Messages from the contact page go here.' })}
        {f('mapQuery', 'Map search', { optional: true, hint: 'What to look up on Google Maps, if the address alone isn’t enough.' })}
      </div>
      <fieldset className={s.fieldset}>
        <legend>Social links</legend>
        <div className={s.grid2}>
          {f('social.instagram', 'Instagram', { optional: true, placeholder: 'https://instagram.com/…' })}
          {f('social.tiktok', 'TikTok', { optional: true, placeholder: 'https://tiktok.com/@…' })}
          {f('social.facebook', 'Facebook', { optional: true, placeholder: 'https://facebook.com/…' })}
          {f('social.x', 'X', { optional: true, placeholder: 'https://x.com/…' })}
        </div>
      </fieldset>
    </>
  );
}

/* ── Opening hours: seven rows, closed days left out of the saved list ── */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
function HoursEditor() {
  const { field, fieldState } = useController({ name: 'value' });
  const { formState } = useFormContext();
  const hours = field.value || [];
  const set = (day, patch) => {
    const has = hours.find((h) => h.day === day);
    const next = has ? hours.map((h) => (h.day === day ? { ...h, ...patch } : h)) : [...hours, { day, open: '09:00', close: '17:00', ...patch }];
    field.onChange(next.sort((x, y) => x.day - y.day));
  };
  const toggle = (day, open) => (open ? set(day, {}) : field.onChange(hours.filter((h) => h.day !== day)));
  return (
    <div className={s.hours} role="group" aria-label="Opening hours">
      {WEEK.map((day) => {
        const h = hours.find((x) => x.day === day);
        const i = hours.indexOf(h);
        const rowErr = i >= 0 ? err(formState.errors, `value.${i}.close`) || err(formState.errors, `value.${i}.open`) : null;
        return (
          <div key={day} className={s.hoursRow} data-closed={!h || undefined}>
            <Checkbox label={WEEKDAYS[day]} checked={!!h} onChange={(e) => toggle(day, e.target.checked)} />
            {h ? (
              <div className={s.hoursTimes}>
                <Input type="time" step={900} label={`${WEEKDAYS[day]} opens`} className={s.timeInput} value={h.open} onChange={(e) => set(day, { open: e.target.value })} error={rowErr && ' '} />
                <span aria-hidden="true">to</span>
                <Input type="time" step={900} label={`${WEEKDAYS[day]} closes`} className={s.timeInput} value={h.close} onChange={(e) => set(day, { close: e.target.value })} error={rowErr && ' '} />
                {rowErr && <span className={s.rowError}>{rowErr}</span>}
              </div>
            ) : (
              <span className={s.closed}>Closed</span>
            )}
          </div>
        );
      })}
      {fieldState.error?.message && <p className={s.rowError}>{fieldState.error.message}</p>}
    </div>
  );
}

/* ── Try-on mode: AI fitting needs a FASHN key on the server ── */
function TryOnMode() {
  const { data } = useQuery({ queryKey: ['tryon', 'mode'], queryFn: tryOnApi.quota, staleTime: 60_000 });
  if (!data?.mode) return null;
  const ai = data.mode === 'ai';
  return (
    <div className={s.modeNote} data-mode={data.mode} role="status">
      {ai ? <Sparkles size={18} aria-hidden="true" /> : <Info size={18} aria-hidden="true" />}
      <div>
        <p className={s.modeTitle}>{ai ? 'AI fitting is on' : 'AI fitting is off: customers get a style board'}</p>
        <p className={s.modeText}>
          {ai
            ? 'Customers see themselves wearing the garment. Each try-on uses one credit on your FASHN account.'
            : 'Without an AI key, the studio shows the customer’s photo beside the style and fabric, clearly labelled as a preview. To dress them in the garment, add FASHN_API_KEY (from fashn.ai) to the API server’s environment and redeploy.'}
        </p>
      </div>
    </div>
  );
}

/* ── Try-on credit packs ── */
function PacksEditor() {
  const { register, control, formState, watch } = useFormContext();
  const { fields, append, remove } = useFieldArray({ control, name: 'value.packs' });
  const packs = watch('value.packs') || [];
  const e = formState.errors;
  return (
    <>
      <Checkbox label="Sell try-on packs" description="People who’ve used their free try-ons for the day can buy more. Packs never expire." {...register('value.enabled')} />
      <div className={s.packs}>
        {fields.map((f, i) => {
          const p = packs[i] || {};
          const each = p.credits > 0 && p.price > 0 ? formatNaira(p.price / p.credits) : null;
          return (
            <div key={f.id} className={s.pack}>
              <Input label="Try-ons" type="number" min={1} inputMode="numeric" error={err(e, `value.packs.${i}.credits`)} {...register(`value.packs.${i}.credits`, { valueAsNumber: true })} />
              <Input label="Price" type="number" min={100} step={100} prefix="₦" inputMode="numeric" error={err(e, `value.packs.${i}.price`)} {...register(`value.packs.${i}.price`, { valueAsNumber: true })} />
              <span className={s.packEach}>{each ? `${each} each` : ''}</span>
              <IconButton label="Remove this pack" className={s.packRemove} onClick={() => remove(i)} disabled={fields.length <= 1}>
                <Trash2 size={16} />
              </IconButton>
            </div>
          );
        })}
      </div>
      {err(e, 'value.packs') && <p className={s.rowError}>{err(e, 'value.packs')}</p>}
      {fields.length < 4 && (
        <Button variant="ghost" size="sm" iconLeft={<Plus size={15} />} onClick={() => append({ id: `pack-${Date.now().toString(36).slice(-6)}`, credits: 10, price: 2000 })}>
          Add a pack
        </Button>
      )}
    </>
  );
}

function Panel({ tab, data }) {
  switch (tab) {
    case 'business':
      return (
        <SettingCard settingKey="business" value={data.business} title="Business details" description="Shown in the footer, on the contact page, in emails and to search engines.">
          {() => <BusinessFields />}
        </SettingCard>
      );
    case 'hours':
      return (
        <SettingCard settingKey="hours" value={data.hours} title="Opening hours" description="Kano time. Online bookings only offer times inside these hours." footnote="Untick a day to close it.">
          {() => <HoursEditor />}
        </SettingCard>
      );
    case 'tryon':
      return (
        <div className={s.stack}>
          <TryOnMode />
          <SettingCard settingKey="tryon.quota" value={data['tryon.quota']} title="Daily free try-ons" description="Resets at midnight, Kano time. Failed try-ons don’t count.">
            {({ register, formState }) => (
              <div className={s.grid2}>
                <Input label="Without an account" type="number" min={0} max={20} error={err(formState.errors, 'value.guestPerDay')} {...register('value.guestPerDay', { valueAsNumber: true })} />
                <Input label="With an account" type="number" min={1} max={100} error={err(formState.errors, 'value.userPerDay')} {...register('value.userPerDay', { valueAsNumber: true })} />
              </div>
            )}
          </SettingCard>
          <SettingCard settingKey="tryon.credits" value={data['tryon.credits']} title="Try-on packs" description="Paid through Paystack. Credits are only added once the payment is confirmed.">
            {() => <PacksEditor />}
          </SettingCard>
          <SettingCard settingKey="tryon.retentionDays" value={data['tryon.retentionDays']} title="Photo privacy" description="How long people’s try-on photos are kept before they’re deleted automatically." footnote="People can always delete their photos sooner from their account.">
            {({ register, formState }) => <Input label="Delete photos after" suffix="days" type="number" min={1} max={90} className={s.narrow} error={err(formState.errors, 'value')} {...register('value', { valueAsNumber: true })} />}
          </SettingCard>
        </div>
      );
    case 'orders':
      return (
        <div className={s.stack}>
          <SettingCard settingKey="orders.depositPct" value={data['orders.depositPct']} title="Deposit" description="Customers can pay this share now and the balance when their garment is ready.">
            {({ register, formState }) => <Input label="Deposit" suffix="%" type="number" min={10} max={90} className={s.narrow} error={err(formState.errors, 'value')} {...register('value', { valueAsNumber: true })} />}
          </SettingCard>
          <SettingCard settingKey="orders.delivery" value={data['orders.delivery']} title="Delivery" description="Charged at checkout. Pickup from the workshop is always free.">
            {({ register, formState }) => (
              <>
                <Input label="Home state" className={s.narrow} error={err(formState.errors, 'value.homeState')} {...register('value.homeState')} />
                <div className={s.grid3}>
                  <Input label="Within the home state" prefix="₦" type="number" min={0} error={err(formState.errors, 'value.local')} {...register('value.local', { valueAsNumber: true })} />
                  <Input label="Elsewhere in Nigeria" prefix="₦" type="number" min={0} error={err(formState.errors, 'value.nationwide')} {...register('value.nationwide', { valueAsNumber: true })} />
                  <Input label="Free over" prefix="₦" type="number" min={0} hint="0 means never free" error={err(formState.errors, 'value.freeOver')} {...register('value.freeOver', { valueAsNumber: true })} />
                </div>
              </>
            )}
          </SettingCard>
        </div>
      );
    case 'academy':
      return (
        <SettingCard settingKey="academy" value={data.academy} title="Certificates" description="The name and title printed above the signature line on every new certificate.">
          {({ register, formState }) => (
            <div className={s.grid2}>
              <Input label="Signed by" error={err(formState.errors, 'value.directorName')} {...register('value.directorName')} />
              <Input label="Their title" error={err(formState.errors, 'value.directorTitle')} {...register('value.directorTitle')} />
            </div>
          )}
        </SettingCard>
      );
    case 'emails':
      return (
        <Suspense fallback={<Skeleton height={520} radius={12} />}>
          <EmailPreviews />
        </Suspense>
      );
    default:
      return null;
  }
}

export default function SettingsAdminPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'business';
  const { data, isLoading, isError, refetch } = useSettings();

  return (
    <div className={a.page}>
      <Seo title="Settings" noindex />
      <header className={a.head}>
        <div>
          <p className={a.eyebrow}>Settings</p>
          <h1 className={a.title}>How the business runs</h1>
          <p className={a.muted}>Changes show on the site within a minute.</p>
        </div>
      </header>

      <Tabs
        items={TABS.map(([id, label]) => ({
          id,
          label,
          content: isLoading ? (
            <Skeleton height={420} radius={12} />
          ) : isError ? (
            <EmptyState title="We couldn’t load the settings" action={<Button onClick={() => refetch()}>Try again</Button>} />
          ) : (
            <Panel tab={id} data={data} />
          ),
        }))}
        value={tab}
        onChange={(id) => setParams({ tab: id }, { replace: true })}
        className={s.tabs}
        panelClassName={s.panel}
      />
    </div>
  );
}
