import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, Send } from 'lucide-react';
import { styleRequestInput } from '@northwear/shared/schemas';
import { GARMENT_LABELS, STYLE_CATEGORIES, WEARER_LABELS } from '@northwear/shared/constants';
import { customStyleEstimate, SEWING_RATES } from '@northwear/shared/pricing';
import { qk, styleRequestsApi } from '@/lib/endpoints';
import { uploadFile } from '@/lib/upload';
import { formatNaira, formatNairaRange } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button, EmptyState, ImageUploader, RadioCards, Skeleton, Textarea } from '@/components/ui';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import { fabricQuery } from './FabricPage';
import f from './fabrics.module.scss';
import s from './yourStyle.module.scss';

/** Caps are made to a pattern of their own; everything else can be sewn from a photo. */
const GARMENTS = STYLE_CATEGORIES.values.filter((c) => c !== 'cap');
const MAX_PHOTOS = 4;
const short = (n) => (n >= 1_000_000 ? `₦${(n / 1_000_000).toFixed(1)}m` : `₦${Math.round(n / 1000)}k`);

/**
 * "Your own style": the customer sends a design (photos of the style and a description)
 * to be sewn in this fabric. Our tailors reply with an exact price; once it's priced the
 * customer adds it to their bag from their account and checks out as usual.
 */
export default function YourStylePage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: fabric, isLoading, isError } = useQuery(fabricQuery(slug));

  const [category, setCategory] = useState('');
  const [gender, setGender] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState([]);
  const [errors, setErrors] = useState({});
  const [attempt, setAttempt] = useState(0);
  const inflight = useRef(new Set());
  const headingRef = useRef(null);

  // Upload each photo the moment it's added, so sending is instant.
  useEffect(() => {
    const update = (id, patch) => setPhotos((all) => all.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    photos
      .filter((p) => p.file && !p.publicId && !p.error && !inflight.current.has(p.id))
      .forEach(async (p) => {
        inflight.current.add(p.id);
        update(p.id, { progress: 0 });
        try {
          const params = await styleRequestsApi.signature();
          const up = await uploadFile(params, p.file, { onProgress: (pct) => update(p.id, { progress: Math.min(pct, 99) }) });
          update(p.id, { publicId: up.publicId, url: up.url, progress: 100 });
        } catch (err) {
          update(p.id, { error: err.message || 'That photo didn’t upload.', progress: undefined });
        }
        inflight.current.delete(p.id);
      });
  }, [photos]);

  const uploading = photos.some((p) => p.file && !p.publicId && !p.error);
  const failed = photos.filter((p) => p.error);

  const send = useMutation({
    mutationFn: (body) => styleRequestsApi.create(body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.myStyleRequests });
      window.scrollTo({ top: 0 });
    },
    onError: (err) => {
      setErrors(err.fields || { root: err.message });
      setAttempt((n) => n + 1);
    },
  });

  // After a failed send, bring the first problem into view (once it has rendered).
  useEffect(() => {
    if (!attempt) return;
    const first = document.querySelector('[data-first-error]');
    if (!first) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    first.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    first.querySelector('input, textarea')?.focus({ preventScroll: true });
  }, [attempt]);

  // The thank-you replaces the form; move focus to it for screen readers.
  useEffect(() => {
    if (send.isSuccess) headingRef.current?.focus();
  }, [send.isSuccess]);

  if (isLoading) {
    return (
      <div className={f.page}>
        <div className={s.layout}>
          <Skeleton height={320} radius={12} />
          <Skeleton lines={8} />
        </div>
      </div>
    );
  }
  if (isError || !fabric) {
    return (
      <div className={f.page}>
        <EmptyState title="We couldn't find that fabric" description="It may have sold out. Choose another from the library." action={<Button to="/fabrics">Fabric library</Button>} />
      </div>
    );
  }

  const estimate = category ? customStyleEstimate(category, fabric.pricePerYard) : null;
  const yards = category ? SEWING_RATES[category]?.yards : null;

  const submit = (e) => {
    e.preventDefault();
    const body = {
      fabric: fabric._id,
      category,
      gender,
      description,
      photos: photos.filter((p) => p.publicId).map((p) => ({ url: p.url, publicId: p.publicId })),
    };
    const parsed = styleRequestInput.safeParse(body);
    if (!parsed.success) {
      const next = {};
      for (const issue of parsed.error.issues) next[issue.path[0]] ??= issue.message;
      setErrors(next);
      setAttempt((n) => n + 1);
      return;
    }
    setErrors({});
    send.mutate(parsed.data);
  };

  if (send.isSuccess) {
    return (
      <div className={f.page}>
        <Seo title={`Your own style in ${fabric.name}`} noindex />
        <div className={s.done}>
          <CheckCircle2 size={40} className={s.doneIcon} aria-hidden="true" />
          <h1 ref={headingRef} tabIndex={-1} className={s.doneTitle}>
            Your design is with our tailors
          </h1>
          <p className={s.doneText}>
            We’ll look at it and email the exact price for your {GARMENT_LABELS[category].toLowerCase()} in {fabric.name} to <strong>{user?.email}</strong>, usually within a working day. Then add it to your bag and check out as usual.
          </p>
          <div className={s.doneActions}>
            <Button to="/account/your-styles">See my designs</Button>
            <Button to={`/fabrics/${fabric.slug}`} variant="secondary" iconLeft={<ArrowLeft size={16} />}>
              Back to {fabric.name}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const firstError = ['root', 'category', 'gender', 'photos', 'description'].find((k) => errors[k]);
  const mark = (k) => (k === firstError ? { 'data-first-error': true } : {});

  return (
    <>
      <Seo title={`Your own style in ${fabric.name}`} description={`Send us a photo of the style you want and we'll sew it in ${fabric.name}.`} noindex />
      <div className={f.page}>
        <nav aria-label="Breadcrumb" className={f.crumbs}>
          <PrefetchLink to="/fabrics">Fabric library</PrefetchLink>
          <ChevronRight size={14} aria-hidden="true" />
          <PrefetchLink to={`/fabrics/${fabric.slug}`}>{fabric.name}</PrefetchLink>
          <ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page">Your own style</span>
        </nav>

        <div className={s.layout}>
          {/* The cloth it will be made in, kept in view while they fill the form in. */}
          <aside className={s.fabric} aria-label="Your fabric">
            <FabricSwatch fabric={fabric} size="100%" className={s.fabricSwatch} />
            <div className={s.fabricText}>
              <p className={f.eyebrow}>Your fabric</p>
              <p className={s.fabricName}>{fabric.name}</p>
              <p className={s.fabricMeta}>
                {fabric.material} · {formatNaira(fabric.pricePerYard)} a yard
              </p>
              <PrefetchLink to="/fabrics" className={s.change}>
                Choose a different fabric
              </PrefetchLink>
            </div>
          </aside>

          <form className={s.form} onSubmit={submit} noValidate>
            <header className={s.head}>
              <p className={f.eyebrow}>Your own style</p>
              <h1 className={s.title}>Have your own design made in {fabric.name}</h1>
              <p className={s.lead}>
                Send us a photo of the style you want (a picture you saw online, in a magazine, or something you already own) and tell us about it. Our tailors will email you an exact price, usually within a working day. Nothing is charged until you check out.
              </p>
            </header>

            {errors.root && (
              <p className={s.formError} role="alert" {...mark('root')}>
                <AlertTriangle size={16} aria-hidden="true" /> {errors.root}
              </p>
            )}

            <div {...mark('category')}>
              <RadioCards
                name="category"
                legend="What would you like made?"
                columns={3}
                size="sm"
                value={category}
                onChange={(v) => (setCategory(v), setErrors((e) => ({ ...e, category: undefined })))}
                error={errors.category}
                options={GARMENTS.map((c) => {
                  const est = customStyleEstimate(c, fabric.pricePerYard);
                  return { value: c, label: GARMENT_LABELS[c], description: est ? `About ${est.low === est.high ? short(est.low) : `${short(est.low)}–${short(est.high)}`}` : 'Priced by our tailors' };
                })}
              />
            </div>

            <div {...mark('gender')}>
              <RadioCards
                name="gender"
                legend="Who is it for?"
                columns={4}
                size="sm"
                value={gender}
                onChange={(v) => (setGender(v), setErrors((e) => ({ ...e, gender: undefined })))}
                error={errors.gender}
                options={Object.entries(WEARER_LABELS).map(([value, label]) => ({ value, label }))}
              />
            </div>

            <div className={s.group} {...mark('photos')}>
              <h2 className={s.groupTitle}>
                Photos of the style <span className={s.optional}>(recommended)</span>
              </h2>
              <p className={s.hint}>Up to {MAX_PHOTOS}: the front, the back, and a close-up of any embroidery. They upload as you add them.</p>
              <ImageUploader value={photos} onChange={setPhotos} maxFiles={MAX_PHOTOS} reorderable label="Add photos of the style" hint="JPG, PNG or WebP" disabled={send.isPending} />
              {failed.length > 0 && (
                <p className={s.formError} role="alert">
                  <AlertTriangle size={16} aria-hidden="true" /> {failed.length === 1 ? 'A photo didn’t upload' : `${failed.length} photos didn’t upload`}. Remove {failed.length === 1 ? 'it' : 'them'} and try again.
                </p>
              )}
            </div>

            <div {...mark('description')}>
              <Textarea
                label="Tell us about it"
                required
                rows={5}
                value={description}
                onChange={(e) => (setDescription(e.target.value), errors.description && setErrors((x) => ({ ...x, description: undefined })))}
                error={errors.description}
                hint="What to copy from the photo and anything to change: sleeves, neckline, length, embroidery, the trousers or cap that go with it."
                placeholder="e.g. Like the photo, but with long sleeves and the embroidery in a tonal thread. Trousers to match."
                maxLength={1500}
              />
            </div>

            <div className={s.estimate} aria-live="polite">
              {estimate ? (
                <>
                  <p className={s.estimateLabel}>Likely price</p>
                  <p className={s.estimateValue}>{formatNairaRange(estimate)}</p>
                  <p className={s.estimateNote}>
                    Making, plus the {yards?.[0] === yards?.[1] ? yards?.[0] : `${yards?.[0]}–${yards?.[1]}`} yards of {fabric.name} it usually takes. Detailed embroidery or beading can add to it; our tailors will send the exact price.
                  </p>
                </>
              ) : (
                <p className={s.estimateNote}>{category ? 'Our tailors will price this one by hand once they’ve seen your design.' : 'Choose what you’d like made to see a likely price.'}</p>
              )}
            </div>

            <div className={s.actions}>
              <Button type="submit" size="lg" iconRight={<Send size={16} />} loading={send.isPending} disabled={uploading}>
                {uploading ? 'Uploading photos…' : 'Send my design'}
              </Button>
              <p className={s.hint}>We’ll email the price to {user?.email}. You can follow it under Your own styles in your account.</p>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
