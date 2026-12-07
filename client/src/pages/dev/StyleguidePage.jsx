import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ArrowRight, Heart, Info, Plus, Scissors, Trash2 } from 'lucide-react';
import {
  Avatar, Badge, Button, Card, CardHeader, Checkbox, Drawer, EmptyState, IconButton, ImageUploader, Img, Input, Modal,
  RadioCards, Select, Skeleton, Stepper, Table, Tabs, Textarea, Tooltip,
} from '@/components/ui';
import { Seo } from '@/components/layout/Seo';
import { useFormDraft } from '@/hooks/useDraft';
import { useRequireAuth } from '@/hooks/useAuth';
import { photos } from '@/config/photos';
import s from './Styleguide.module.scss';

const swatches = ['bg', 'bg-alt', 'surface', 'ink', 'muted', 'line', 'accent', 'gold', 'danger', 'success', 'band'];

/* A real multi-step form: inline validation on blur, Back keeps data, autosave survives refresh. */
const stepSchemas = [
  z.object({ fullName: z.string().trim().min(2, 'Tell us your name'), phone: z.string().trim().min(10, 'Enter a phone number we can call') }),
  z.object({ occasion: z.string().min(1, 'Choose an occasion'), garments: z.array(z.string()).min(1, 'Pick at least one garment') }),
  z.object({ notes: z.string().max(400).optional() }),
];
const fullSchema = stepSchemas.reduce((a, b) => a.merge(b));
const steps = [
  { id: 'you', label: 'About you' },
  { id: 'what', label: 'What you need' },
  { id: 'notes', label: 'Notes' },
  { id: 'review', label: 'Review' },
];

function StepperDemo() {
  const [step, setStep] = useState(0);
  const form = useForm({ resolver: zodResolver(fullSchema), mode: 'onTouched', defaultValues: { fullName: '', phone: '', occasion: '', garments: [], notes: '' } });
  const draft = useFormDraft(form, 'styleguide-demo', { extra: () => ({ step }) });
  const { register, control, formState, trigger, getValues } = form;
  const e = formState.errors;

  const next = async () => {
    const fields = Object.keys(stepSchemas[step]?.shape || {});
    if (await trigger(fields, { shouldFocus: true })) setStep((n) => n + 1);
  };

  return (
    <Card>
      <CardHeader title="Multi-step form" description="Validates per step on blur. Type something, then refresh the page." />
      {draft.hasDraft && (
        <div className={s.resume} role="status">
          <span>You have an unfinished request from before.</span>
          <Button
            size="sm"
            onClick={() => {
              const d = draft.restore();
              if (d?.extra?.step != null) setStep(Math.min(d.extra.step, 2));
            }}
          >
            Resume where you left off
          </Button>
          <Button size="sm" variant="ghost" onClick={draft.discard}>
            Start fresh
          </Button>
        </div>
      )}
      <Stepper steps={steps} current={step} onStepClick={setStep} className={s.stepper} />
      <form
        className={s.stepBody}
        onSubmit={form.handleSubmit(() => {
          draft.clear();
          toast.success('Request sent. We will WhatsApp you within the hour.');
          form.reset();
          setStep(0);
        })}
        noValidate
      >
        {step === 0 && (
          <div className={s.grid2}>
            <Input label="Full name" required error={e.fullName?.message} {...register('fullName')} />
            <Input label="Phone" required type="tel" error={e.phone?.message} {...register('phone')} />
          </div>
        )}
        {step === 1 && (
          <>
            <Select label="Occasion" required placeholder="Choose one" error={e.occasion?.message} options={[{ value: 'sallah', label: 'Sallah' }, { value: 'wedding', label: 'Wedding' }, { value: 'office', label: 'Office' }]} {...register('occasion')} />
            <Controller
              control={control}
              name="garments"
              render={({ field }) => (
                <RadioCards
                  multiple
                  name="garments"
                  legend="Garments"
                  columns={3}
                  value={field.value}
                  onChange={(v) => {
                    field.onChange(v);
                    field.onBlur();
                  }}
                  error={e.garments?.message}
                  options={[
                    { value: 'kaftan', label: 'Kaftan', description: 'From ₦45,000' },
                    { value: 'babban_riga', label: 'Babban riga', description: 'From ₦180,000' },
                    { value: 'suit', label: 'Suit', description: 'From ₦250,000' },
                  ]}
                />
              )}
            />
          </>
        )}
        {step === 2 && <Textarea label="Anything we should know?" optional maxLength={400} placeholder="Colours, dates, fabric you already have…" {...register('notes')} />}
        {step === 3 && (
          <dl className={s.review}>
            {Object.entries(getValues()).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{Array.isArray(v) ? v.join(', ') || '–' : v || '–'}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className={s.stepActions}>
          {step > 0 && (
            <Button variant="ghost" onClick={() => setStep((n) => n - 1)}>
              Back
            </Button>
          )}
          {step < 3 ? (
            <Button onClick={next} iconRight={<ArrowRight />}>
              Continue
            </Button>
          ) : (
            <Button type="submit">Send request</Button>
          )}
        </div>
        {draft.savedAt && <p className={s.saved}>Draft saved {new Date(draft.savedAt).toLocaleTimeString()}</p>}
      </form>
    </Card>
  );
}

const demoRows = [
  { id: '1', name: 'Amina Yusuf', item: 'Silk Abaya', stage: 'Sewing', total: '₦85,000' },
  { id: '2', name: 'Ibrahim Musa', item: 'Kano Babban Riga', stage: 'Fitting', total: '₦300,000' },
  { id: '3', name: 'Zainab Lawal', item: 'Atampa Occasion Gown', stage: 'Cutting', total: '₦70,000' },
];

export default function StyleguidePage() {
  const [modal, setModal] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [plan, setPlan] = useState('deposit');
  const [files, setFiles] = useState([]);
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });
  const [selected, setSelected] = useState(new Set());
  const requireAuth = useRequireAuth();

  return (
    <div className={s.page}>
      <Seo title="Design system" noindex />
      <header className={s.header}>
        <p className={s.eyebrow}>Design system</p>
        <h1 className={s.h1}>The North Wear pattern book</h1>
        <p className={s.lead}>Every building block the product is made from, in one place. Toggle dark mode in the header to check both themes.</p>
      </header>

      <section className={s.section}>
        <h2 className={s.h2}>Colour</h2>
        <div className={s.swatches}>
          {swatches.map((c) => (
            <div key={c} className={s.swatch}>
              <span style={{ background: `var(--color-${c})` }} />
              <code>--color-{c}</code>
            </div>
          ))}
        </div>
      </section>

      <section className={s.section}>
        <h2 className={s.h2}>Type</h2>
        <p className={s.display}>Robes that fall the way they should</p>
        <p className={s.caps}>The custom experience</p>
        <p className={s.lead}>Manrope for reading. Cormorant Garamond for moments that deserve it.</p>
      </section>

      <section className={s.section}>
        <h2 className={s.h2}>Buttons</h2>
        <div className={s.row}>
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive" iconLeft={<Trash2 />}>Delete</Button>
          <Button variant="gold">Gold</Button>
          <Button loading>Saving</Button>
          <Button variant="link" iconRight={<ArrowRight />}>Learn more</Button>
          <IconButton label="Add to wishlist" variant="outline"><Heart /></IconButton>
        </div>
        <div className={s.dark}>
          <Button variant="light">On photography</Button>
        </div>
      </section>

      <section className={s.section}>
        <h2 className={s.h2}>Form controls</h2>
        <div className={s.grid2}>
          <Input label="Email" placeholder="you@example.com" hint="We'll send your receipt here." />
          <Input label="Chest" suffix="cm" inputMode="decimal" error="That looks small for an adult chest. Double-check?" defaultValue="42" />
          <Input label="Password" type="password" defaultValue="kaftan2026" />
          <Select label="Delivery" options={[{ value: 'pickup', label: 'Collect from the workshop' }, { value: 'delivery', label: 'Deliver to me' }]} />
          <Textarea label="Notes" optional maxLength={200} />
          <div>
            <Checkbox label="Remember my measurements" description="Saved to your account, never shared." defaultChecked />
            <Checkbox label="I agree to the terms" error="Please accept to continue" />
          </div>
        </div>
        <RadioCards
          name="plan"
          legend="Payment plan"
          value={plan}
          onChange={setPlan}
          options={[
            { value: 'full', label: 'Pay in full', description: 'Nothing more to pay at collection' },
            { value: 'deposit', label: '50% deposit', description: 'Pay the balance when it’s ready', meta: 'Most popular' },
          ]}
        />
        <RadioCards
          name="fabric"
          legend="Fabric"
          size="sm"
          columns={4}
          value="voile"
          onChange={() => {}}
          options={[
            { value: 'voile', label: 'Ivory voile', swatch: '#F4F0E6' },
            { value: 'shadda', label: 'Midnight shadda', swatch: '#1C2541', priceDelta: 3000 },
            { value: 'brocade', label: 'Champagne brocade', swatch: '#D8C59A', priceDelta: 26000 },
            { value: 'atiku', label: 'Emerald atiku', swatch: '#1F5A43', disabled: true },
          ]}
        />
      </section>

      <section className={s.section}>
        <StepperDemo />
      </section>

      <section className={s.section}>
        <h2 className={s.h2}>Overlays & feedback</h2>
        <div className={s.row}>
          <Button variant="secondary" onClick={() => setModal(true)}>Open modal (sheet on phones)</Button>
          <Button variant="secondary" onClick={() => setDrawer(true)}>Open drawer</Button>
          <Button variant="secondary" onClick={() => toast.success('Added to your bag')}>Success toast</Button>
          <Button variant="secondary" onClick={() => toast.error("Couldn't save. Check your connection.")}>Error toast</Button>
          <Button variant="secondary" onClick={() => requireAuth((u) => toast.success(`Saved to ${u.name.split(' ')[0]}'s designs`), { reason: 'Sign in to save this design. You will come right back here.' })}>
            Action that needs an account
          </Button>
          <Tooltip content="Measured from the base of the neck to the hem">
            <IconButton label="What is kaftan length?" variant="outline"><Info /></IconButton>
          </Tooltip>
        </div>
        <Modal open={modal} onClose={() => setModal(false)} title="Remove this item?" description="It will move to your wishlist so you can find it later." footer={<><Button variant="ghost" onClick={() => setModal(false)}>Keep it</Button><Button variant="destructive" onClick={() => setModal(false)}>Remove</Button></>}>
          <p>The Kano Babban Riga in champagne brocade, with full hand embroidery.</p>
        </Modal>
        <Drawer open={drawer} onClose={() => setDrawer(false)} title="Your bag" footer={<Button fullWidth>Checkout</Button>}>
          <EmptyState compact icon={<Scissors />} title="Your bag is empty" description="Start with a style, or try one on first." action={<Button size="sm" to="/collections">Browse styles</Button>} />
        </Drawer>
      </section>

      <section className={s.section}>
        <h2 className={s.h2}>Tabs, badges, avatars</h2>
        <Tabs
          items={[
            { id: 'a', label: 'Details', content: <p className={s.lead}>Three-piece set, fully lined yoke.</p> },
            { id: 'b', label: 'Fabrics', count: 5, content: <p className={s.lead}>Voile, brocade and shadda.</p> },
            { id: 'c', label: 'Reviews', content: <p className={s.lead}>No reviews yet.</p> },
          ]}
        />
        <div className={s.row}>
          <Badge>Neutral</Badge>
          <Badge tone="accent">In production</Badge>
          <Badge tone="gold">Verified graduate</Badge>
          <Badge tone="success">Delivered</Badge>
          <Badge tone="danger">Overdue</Badge>
          <Badge tone="outline">Draft</Badge>
          <Avatar name="Hauwa Abdullahi" />
          <Avatar name="Sani Garba" size={32} />
          <Avatar name="Yusuf Bello" size={24} />
        </div>
      </section>

      <section className={s.section}>
        <h2 className={s.h2}>Loading & empty states</h2>
        <div className={s.grid3}>
          <Card>
            <Skeleton height={180} radius={8} />
            <Skeleton lines={2} />
            <Skeleton width={90} height={14} />
          </Card>
          <EmptyState icon={<Plus />} title="No measurements yet" description="Add yours once and reorder in a tap." action={<Button size="sm">Add measurements</Button>} />
          <Card padding="none" className={s.imgCard}>
            <Img src={photos.threads} alt="Spools of coloured thread" ratio={4 / 3} sizes="400px" />
            <div className={s.imgCardBody}>Responsive image with blur-up</div>
          </Card>
        </div>
      </section>

      <section className={s.section}>
        <h2 className={s.h2}>Image uploader</h2>
        <div className={s.grid2}>
          <ImageUploader value={files} onChange={setFiles} capture="user" minHeight={768} label="Drop a full-length photo" hint="Compressed in your browser before upload" />
          <p className={s.lead}>Files are checked and compressed to about 1600px before anything leaves the phone, so uploads stay fast on mobile data.</p>
        </div>
      </section>

      <section className={s.section}>
        <h2 className={s.h2}>Table</h2>
        <Table
          caption="Demo orders"
          columns={[
            { key: 'name', header: 'Customer', sortable: true },
            { key: 'item', header: 'Garment', hideable: true },
            { key: 'stage', header: 'Stage', cell: (r) => <Badge tone="accent" size="sm">{r.stage}</Badge> },
            { key: 'total', header: 'Total', align: 'right', sortable: true },
          ]}
          rows={[...demoRows].sort((a, b) => (sort.dir === 'asc' ? 1 : -1) * String(a[sort.key]).localeCompare(String(b[sort.key])))}
          sort={sort}
          onSortChange={setSort}
          selectable
          selected={selected}
          onSelectedChange={setSelected}
          bulkActions={() => <Button size="sm" variant="secondary">Mark as ready</Button>}
          pagination={{ page: 1, pages: 1, total: 3, limit: 20, onPageChange: () => {} }}
        />
      </section>
    </div>
  );
}
