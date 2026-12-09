import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, m as motion } from 'framer-motion';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, Bookmark, Clock, Image as ImageIcon, PenLine, ShoppingBag } from 'lucide-react';
import { toast } from 'sonner';
import { computeStylePrice, defaultSelections, sanitizeSelections } from '@northwear/shared/pricing';
import { STYLE_CATEGORY_LABELS } from '@northwear/shared/constants';
import { designsApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { useRequireAuth, useAuth } from '@/hooks/useAuth';
import { useAddToCart } from '@/hooks/useCart';
import { usePersistentDraft } from '@/hooks/usePersistentDraft';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { styleQuery } from '@/pages/catalogue/StylePage';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button, Stepper, RadioCards, Input, EmptyState, Skeleton, Img } from '@/components/ui';
import { TryOnButton } from '@/components/catalogue/TryOnButton';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import { GarmentSketch } from '@/components/configurator/GarmentSketch';
import { EMPTY_OWN_FABRIC, OwnFabricChoice, ownFabricBody, ownFabricErrors } from '@/components/configurator/OwnFabric';
import { PriceTicker } from '@/components/commerce/PriceTicker';
import { ResumeBanner } from '@/components/commerce/ResumeBanner';
import s from './configurator.module.scss';

const STEPS = [
  { id: 'fabric', label: 'Fabric' },
  { id: 'style', label: 'Style options' },
  { id: 'monogram', label: 'Monogram' },
  { id: 'review', label: 'Review' },
];

function initialState(style, { fabricId, design } = {}) {
  const fabrics = style.allowedFabrics || [];
  const pick = (id) => fabrics.find((f) => String(f._id) === String(id));
  const fabric = pick(design?.fabric?.id || fabricId) || pick(style.defaultFabric) || fabrics[0];
  return {
    fabric: fabric ? String(fabric._id) : null,
    // The customer's own cloth instead of ours: { description, yards, handover }, or null.
    ownFabric: design?.ownFabric || null,
    selections: { ...defaultSelections(style), ...sanitizeSelections(style, design?.selections || {}) },
    monogram: design?.monogram || '',
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function Preview({ style, fabric, state, view, setView }) {
  const photo = style.images?.[0];
  return (
    <div className={s.preview}>
      <div className={s.stage}>
        <AnimatePresence mode="wait" initial={false}>
          {view === 'sketch' ? (
            <motion.div key="sketch" className={s.sketchWrap} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <GarmentSketch category={style.category} fabric={state.ownFabric ? null : fabric} selections={state.selections} monogram={state.monogram} className={s.sketch} title={`Sketch of your ${style.name} in ${state.ownFabric ? 'your own fabric' : fabric?.name || 'your fabric'}`} />
            </motion.div>
          ) : (
            <motion.div key="photo" className={s.photoWrap} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <Img src={photo?.url} alt={photo?.alt || style.name} ratio={4 / 5} sizes="(min-width: 1024px) 45vw, 100vw" />
            </motion.div>
          )}
        </AnimatePresence>
        <div className={s.viewToggle} role="group" aria-label="Preview">
          <button type="button" aria-pressed={view === 'sketch'} onClick={() => setView('sketch')}>
            <PenLine size={14} aria-hidden="true" /> Your design
          </button>
          <button type="button" aria-pressed={view === 'photo'} onClick={() => setView('photo')}>
            <ImageIcon size={14} aria-hidden="true" /> Photo
          </button>
        </div>
        {view === 'sketch' && state.ownFabric ? (
          <p className={s.fabricChip}>Your own fabric</p>
        ) : (
          fabric &&
          view === 'sketch' && (
            <p className={s.fabricChip}>
              <FabricSwatch fabric={fabric} size={16} /> {fabric.name}
            </p>
          )
        )}
      </div>
    </div>
  );
}

function FabricStep({ style, value, ownFabric, onChange, onOwnChange, errors }) {
  const fabrics = style.allowedFabrics || [];
  return (
    <fieldset className={s.fieldset}>
      <legend className={s.legend}>Choose your fabric</legend>
      <p className={s.help}>Every fabric here suits this style and is included in the price. Tap one to see it on the sketch, or bring your own.</p>
      <div className={s.fabricGrid}>
        {fabrics.map((f) => {
          const on = !ownFabric && String(f._id) === value;
          return (
            <label key={f._id} className={clsx(s.fabricCard, on && s.fabricOn)}>
              <input type="radio" name="fabric" value={f._id} checked={on} onChange={() => onChange(String(f._id))} className="visually-hidden" />
              <FabricSwatch fabric={f} size={52} selected={on} />
              <span className={s.fabricName}>{f.name}</span>
              <span className={s.fabricMeta}>
                {f.material}
                {f.origin ? ` · ${f.origin}` : ''}
              </span>
              {!f.inStock && <span className={s.fabricLow}>Made to order, +3 days</span>}
            </label>
          );
        })}
      </div>
      <OwnFabricChoice
        style={style}
        selected={!!ownFabric}
        value={ownFabric || EMPTY_OWN_FABRIC}
        onSelect={() => onOwnChange(ownFabric || EMPTY_OWN_FABRIC)}
        onChange={onOwnChange}
        errors={errors}
      />
    </fieldset>
  );
}

function OptionsStep({ style, selections, onChange }) {
  if (!style.optionGroups?.length) return <p className={s.help}>This style is made one way, beautifully. Nothing to choose here.</p>;
  return (
    <div className={s.groups}>
      {style.optionGroups.map((g) => (
        <RadioCards
          key={g.key}
          name={`opt-${g.key}`}
          legend={g.type === 'multi' ? `${g.label} (choose any)` : g.label}
          multiple={g.type === 'multi'}
          value={selections[g.key] ?? (g.type === 'multi' ? [] : '')}
          onChange={(v) => onChange({ ...selections, [g.key]: v })}
          columns={g.options.length > 3 ? 2 : g.options.length}
          size="sm"
          options={g.options.map((o) => ({ value: o.key, label: o.label, description: o.description, priceDelta: o.priceDelta || 0 }))}
        />
      ))}
    </div>
  );
}

function MonogramStep({ value, onChange }) {
  const [on, setOn] = useState(!!value);
  return (
    <fieldset className={s.fieldset}>
      <legend className={s.legend}>A monogram, if you like</legend>
      <p className={s.help}>Your initials, hand-embroidered on the chest in the same thread as the rest of the work. It’s on us.</p>
      <RadioCards
        name="monogram-on"
        legend="Monogram"
        hideLegend
        columns={2}
        size="sm"
        value={on ? 'yes' : 'no'}
        onChange={(v) => {
          setOn(v === 'yes');
          if (v === 'no') onChange('');
        }}
        options={[
          { value: 'no', label: 'No monogram' },
          { value: 'yes', label: 'Add my initials' },
        ]}
      />
      {on && (
        <Input
          label="Initials or a short name"
          hint="Up to 12 characters. Most people choose two or three initials."
          value={value}
          maxLength={12}
          autoFocus
          autoCapitalize="characters"
          onChange={(e) => onChange(e.target.value.replace(/[^\p{L}\p{N} .&'-]/gu, ''))}
          className={s.monoInput}
        />
      )}
    </fieldset>
  );
}

function ReviewStep({ style, fabric, state, price }) {
  const rows = (style.optionGroups || []).map((g) => {
    const chosen = state.selections[g.key];
    const keys = Array.isArray(chosen) ? chosen : chosen ? [chosen] : [];
    const opts = keys.map((k) => g.options.find((o) => o.key === k)).filter(Boolean);
    return { key: g.key, label: g.label, value: opts.map((o) => o.label).join(', ') || 'None', delta: opts.reduce((n, o) => n + (o.priceDelta || 0), 0) };
  });
  return (
    <div>
      <h2 className={s.legend}>Your {style.name}</h2>
      <dl className={s.summary}>
        {state.ownFabric ? (
          <div>
            <dt>Fabric</dt>
            <dd>Your own: {state.ownFabric.description}</dd>
            <dd className={s.delta}>Not charged</dd>
          </div>
        ) : (
          <div>
            <dt>Fabric</dt>
            <dd>
              <FabricSwatch fabric={fabric} size={16} /> {fabric?.name}
            </dd>
            <dd className={s.delta}>Included</dd>
          </div>
        )}
        {rows.map((r) => (
          <div key={r.key}>
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
            <dd className={s.delta}>{r.delta ? `+${formatNaira(r.delta)}` : '—'}</dd>
          </div>
        ))}
        <div>
          <dt>Monogram</dt>
          <dd>{state.monogram ? `“${state.monogram}”` : 'None'}</dd>
          <dd className={s.delta}>{state.monogram ? 'Free' : '—'}</dd>
        </div>
        <div className={s.totalRow}>
          <dt>Total</dt>
          <dd />
          <dd className={s.delta}>{formatNaira(price)}</dd>
        </div>
      </dl>
      <p className={s.turnaround}>
        <Clock size={16} aria-hidden="true" /> Ready in about {style.turnaroundDays} days once we have your measurements{state.ownFabric ? ' and your fabric' : ''}. You’ll add measurements at checkout, or book a visit and we’ll take them.
        {state.ownFabric && (state.ownFabric.handover === 'courier' ? ' Send the fabric with your order number on the parcel.' : ' Bring the fabric to the workshop with your order number.')}
      </p>
    </div>
  );
}

function ConfiguratorSkeleton() {
  return (
    <div className={s.page}>
      <div className={s.layout} aria-busy="true" aria-label="Loading">
        <Skeleton height="min(64vh, 640px)" radius={12} />
        <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
          <Skeleton height={14} width="30%" />
          <Skeleton height={40} width="70%" />
          <Skeleton height={36} />
          <Skeleton height={220} radius={12} />
        </div>
      </div>
    </div>
  );
}

export default function ConfiguratorPage() {
  const { styleSlug } = useParams();
  const [params, setParams] = useSearchParams();
  const designId = params.get('design');
  const { isAuthenticated } = useAuth();
  const { data: style, isLoading, isError, error } = useQuery(styleQuery(styleSlug));
  const designs = useQuery({ queryKey: qk.designs, queryFn: designsApi.list, enabled: !!designId && isAuthenticated });
  const draft = usePersistentDraft(`configurator:${styleSlug}`);
  const reduced = usePrefersReducedMotion();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const requireAuth = useRequireAuth();
  const addToCart = useAddToCart();
  const [state, setState] = useState(null);
  const [step, setStep] = useState(0);
  const [view, setView] = useState('sketch');
  const [touched, setTouched] = useState(false);
  const [offerResume, setOfferResume] = useState(false);
  // Shown once someone tries to move on with an incomplete own-fabric form, then kept live.
  const [fabricErrors, setFabricErrors] = useState(null);
  const panelRef = useRef(null);

  // Start from: a saved design (?design=), else the fabric in the URL, else the defaults.
  useEffect(() => {
    if (!style) return;
    if (designId && isAuthenticated && !designs.data) return;
    const design = designs.data?.find((d) => d.id === designId);
    setState(initialState(style, { fabricId: params.get('fabric'), design }));
    setStep(0);
    setTouched(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [style, designs.data, designId]);

  useEffect(() => {
    if (!style || !draft.ready || !draft.saved?.data || designId) return;
    const base = initialState(style, { fabricId: params.get('fabric') });
    const d = draft.saved.data;
    setOfferResume(!same({ fabric: d.fabric, ownFabric: d.ownFabric || null, selections: d.selections, monogram: d.monogram }, base) || (d.step || 0) > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [style, draft.ready, draft.saved, designId]);

  useEffect(() => {
    if (touched && state) draft.save({ ...state, step });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, step, touched]);

  const fabric = useMemo(() => style?.allowedFabrics?.find((f) => String(f._id) === state?.fabric), [style, state?.fabric]);
  const price = style && state ? computeStylePrice(style, state.selections, { ownFabric: !!state.ownFabric }) : 0;

  const update = (patch) => {
    setTouched(true);
    setOfferResume(false);
    setState((st) => ({ ...st, ...patch }));
    if (fabricErrors && 'ownFabric' in patch) setFabricErrors(patch.ownFabric ? ownFabricErrors(patch.ownFabric) : null);
    if (patch.fabric) setParams((p) => ({ ...Object.fromEntries(p), fabric: patch.fabric }), { replace: true, preventScrollReset: true });
  };
  const goto = (i) => {
    setStep(i);
    setTouched(true);
    if (window.innerWidth < 1024) panelRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  const save = useMutation({
    mutationFn: () => {
      const body = { style: style.id || style._id, fabric: state.fabric || undefined, selections: state.selections, monogram: state.monogram || undefined };
      return designId && designs.data?.some((d) => d.id === designId) ? designsApi.update(designId, body) : designsApi.create(body);
    },
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: qk.designs });
      if (!designId) setParams((p) => ({ ...Object.fromEntries(p), design: d.id }), { replace: true });
      toast.success(designId ? 'Design updated' : 'Design saved', { description: 'Find it any time under Saved designs.', action: { label: 'View', onClick: () => navigate('/account/saved-designs') } });
    },
    onError: (err) => toast.error(err.message),
  });

  const add = () =>
    addToCart.mutate(
      {
        style: style.id || style._id,
        ...(state.ownFabric ? { ownFabric: ownFabricBody(state.ownFabric) } : { fabric: state.fabric || undefined }),
        selections: state.selections,
        monogram: state.monogram || undefined,
      },
      { onSuccess: () => draft.clear() }
    );

  if (isLoading || (style && !state)) return <ConfiguratorSkeleton />;
  if (isError) {
    return (
      <div className={s.page}>
        <EmptyState title={error.status === 404 ? 'This style has moved on' : 'We couldn’t open the designer'} description={error.message} action={<Button to="/collections">Browse styles</Button>} />
      </div>
    );
  }

  const last = step === STEPS.length - 1;
  const canTry = style.tryOn?.available;
  // Nothing leaves the fabric step (or reaches the bag) with half an own-fabric form.
  const next = () => {
    if ((step === 0 || last) && state.ownFabric) {
      const errs = ownFabricErrors(state.ownFabric);
      if (Object.keys(errs).length) {
        setFabricErrors(errs);
        if (step !== 0) goto(0);
        return;
      }
    }
    return last ? add() : goto(step + 1);
  };

  return (
    <>
      <Seo title={`Customise: ${style.name}`} description={`Choose the fabric, details and monogram for your ${style.name}.`} />
      <div className={s.page}>
        <nav className={s.crumbs} aria-label="Breadcrumb">
          <PrefetchLink to={`/styles/${style.slug}`}>
            <ArrowLeft size={14} aria-hidden="true" /> Back to {style.name}
          </PrefetchLink>
        </nav>

        {offerResume && (
          <ResumeBanner
            savedAt={draft.saved?.savedAt}
            onResume={() => {
              const d = draft.saved.data;
              setState(initialState(style, { design: { fabric: { id: d.fabric }, ownFabric: d.ownFabric, selections: d.selections, monogram: d.monogram } }));
              setStep(Math.min(d.step || 0, STEPS.length - 1));
              setOfferResume(false);
              setTouched(true);
            }}
            onDiscard={() => {
              draft.clear();
              setOfferResume(false);
            }}
          >
            You were designing this {style.name}. Pick up where you left off?
          </ResumeBanner>
        )}

        <div className={s.layout}>
          <Preview style={style} fabric={fabric} state={state} view={view} setView={setView} />

          <section className={s.panel} ref={panelRef} aria-labelledby="cfg-title">
            <header className={s.head}>
              <p className={s.eyebrow}>{STYLE_CATEGORY_LABELS[style.category]} · made to measure</p>
              <h1 id="cfg-title" className={s.title}>
                {style.name}
              </h1>
              <PriceTicker value={price} className={s.price} />
            </header>

            <Stepper steps={STEPS} current={step} onStepClick={goto} className={s.stepper} />

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step}
                className={s.stepBody}
                initial={reduced ? false : { opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, x: -12 }}
                transition={{ duration: 0.2 }}
              >
                {step === 0 && (
                  <FabricStep
                    style={style}
                    value={state.fabric}
                    ownFabric={state.ownFabric}
                    onChange={(id) => update({ fabric: id, ownFabric: null })}
                    onOwnChange={(v) => update({ ownFabric: v })}
                    errors={fabricErrors || {}}
                  />
                )}
                {step === 1 && <OptionsStep style={style} selections={state.selections} onChange={(sel) => update({ selections: sel })} />}
                {step === 2 && <MonogramStep value={state.monogram} onChange={(m) => update({ monogram: m })} />}
                {step === 3 && <ReviewStep style={style} fabric={fabric} state={state} price={price} />}
              </motion.div>
            </AnimatePresence>

            <div className={s.nav}>
              {step > 0 ? (
                <Button variant="ghost" iconLeft={<ArrowLeft size={16} />} onClick={() => goto(step - 1)}>
                  Back
                </Button>
              ) : (
                <span />
              )}
              <Button size="lg" onClick={next} loading={addToCart.isPending} iconRight={last ? <ShoppingBag size={16} /> : <ArrowRight size={16} />} className={s.navNext}>
                {last ? `Add to bag · ${formatNaira(price)}` : `Next: ${STEPS[step + 1].label}`}
              </Button>
            </div>

            <div className={s.extras}>
              {canTry && (
                <TryOnButton styleSlug={style.slug} fabricId={state.ownFabric ? undefined : state.fabric || undefined} selections={state.selections} variant="secondary">
                  Try it on me
                </TryOnButton>
              )}
              <Button
                variant="secondary"
                iconLeft={<Bookmark size={16} />}
                loading={save.isPending}
                onClick={() => requireAuth(() => save.mutate(), { reason: 'Sign in to save this design. Everything you chose stays as it is.' })}
              >
                {designId ? 'Update saved design' : 'Save design'}
              </Button>
            </div>
          </section>
        </div>
      </div>

      {/* Phones: price and the next step always in reach. */}
      <div className={s.sticky} data-sticky-cta>
        <div>
          <p className={s.stickyLabel}>{STEPS[step].label}</p>
          <PriceTicker value={price} className={s.stickyPrice} />
        </div>
        <Button onClick={next} loading={addToCart.isPending}>
          {last ? 'Add to bag' : 'Next'}
        </Button>
      </div>
    </>
  );
}
