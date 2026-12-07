import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, BadgeCheck, Check, CheckCircle2, FileText, Loader2, Plus, RotateCcw, Send, Trash2, Upload } from 'lucide-react';
import { applicantDetailsSchema, portfolioSchema } from '@northwear/shared/schemas';
import { CAREERS, ERROR_CODES } from '@northwear/shared/constants';
import { careersApi, qk } from '@/lib/endpoints';
import { uploadFile } from '@/lib/upload';
import { applyDraftKey, TALENT_POOL } from '@/lib/careers';
import { useAuth, useRequireAuth } from '@/hooks/useAuth';
import { usePersistentDraft } from '@/hooks/usePersistentDraft';
import { Seo } from '@/components/layout/Seo';
import { Badge, Button, Checkbox, EmptyState, ImageUploader, Input, Skeleton, Stepper, Textarea } from '@/components/ui';
import f from '@/pages/academy/enrol.module.scss'; // the same step-form shell as enrolment
import s from './apply.module.scss';

const STEPS = [
  { id: 'details', label: 'About you' },
  { id: 'work', label: 'Your work' },
  { id: 'review', label: 'Review & send' },
];
const blankDetails = { name: '', email: '', phone: '', location: '', yearsExperience: '', coverNote: '' };

/** First message per field from a zod result, keyed by the top-level field. */
const fieldErrors = (issues) => {
  const out = {};
  for (const i of issues) out[i.path[0]] ??= i.message;
  return out;
};

export default function ApplyPage() {
  const { jobSlug } = useParams();
  const talentPool = jobSlug === TALENT_POOL;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const requireAuth = useRequireAuth();

  const jobQuery = useQuery({ queryKey: qk.job(jobSlug), queryFn: () => careersApi.job(jobSlug), enabled: !talentPool, staleTime: 60_000 });
  const job = talentPool ? null : jobQuery.data;

  const draft = usePersistentDraft(applyDraftKey(jobSlug));
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState(blankDetails);
  const [photos, setPhotos] = useState([]);
  const [cv, setCv] = useState(null);
  const [skills, setSkills] = useState([]);
  const [certNo, setCertNo] = useState('');
  const [cert, setCert] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const restored = useRef(false);
  const headingRef = useRef(null);
  const firstRender = useRef(true);
  const inflight = useRef(new Set());

  // Put back what they had (after a refresh, or coming back after signing in).
  useEffect(() => {
    if (!draft.ready || restored.current) return;
    restored.current = true;
    const d = draft.saved?.data;
    if (!d) return;
    setDetails({ ...blankDetails, ...(d.details || {}) });
    setPhotos((d.photos || []).filter((p) => p.publicId).map((p) => ({ id: p.publicId, publicId: p.publicId, url: p.url, caption: p.caption || '' })));
    setCv(d.cv || null);
    setSkills(d.skills || []);
    setCertNo(d.certNo || '');
    setCert(d.cert || null);
    if (typeof d.step === 'number') setStep(Math.min(d.step, 2));
  }, [draft.ready, draft.saved]);

  // Signing in fills any gaps from the account.
  useEffect(() => {
    if (!user) return;
    setDetails((d) => ({ ...d, name: d.name || user.name || '', email: d.email || user.email || '', phone: d.phone || user.phone || '' }));
  }, [user]);

  // Autosave. Only finished uploads go in the draft; a File can't survive a refresh.
  useEffect(() => {
    if (!restored.current || done) return;
    draft.save({
      step,
      details,
      photos: photos.filter((p) => p.publicId).map(({ publicId, url, caption }) => ({ publicId, url, caption })),
      cv,
      skills,
      certNo,
      cert,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, details, photos, cv, skills, certNo, cert]);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  // Upload each photo the moment it's added.
  useEffect(() => {
    const update = (id, patch) => setPhotos((all) => all.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    photos
      .filter((p) => p.file && !p.publicId && !p.error && !inflight.current.has(p.id))
      .forEach(async (p) => {
        inflight.current.add(p.id);
        update(p.id, { progress: 0 });
        try {
          const params = await careersApi.signature();
          const up = await uploadFile(params, p.file, { onProgress: (pct) => update(p.id, { progress: Math.min(pct, 99) }) });
          update(p.id, { publicId: up.publicId, url: up.url, progress: 100 });
        } catch (err) {
          update(p.id, { error: err.message || 'That photo didn’t upload.', progress: undefined });
        } finally {
          inflight.current.delete(p.id);
        }
      });
  }, [photos]);

  // Pressed Continue before the photos finished? Take the warning away once enough have landed.
  const uploadedCount = photos.filter((p) => p.publicId).length;
  useEffect(() => {
    if (uploadedCount >= CAREERS.MIN_PORTFOLIO) setErrors((e) => (e.portfolio ? { ...e, portfolio: undefined } : e));
  }, [uploadedCount]);

  if (!talentPool && jobQuery.isLoading) return <ApplySkeleton />;
  if (!talentPool && jobQuery.isError)
    return (
      <div className={f.page}>
        <EmptyState
          title={jobQuery.error?.status === 404 ? 'That role isn’t open any more' : 'We couldn’t load this page'}
          description={jobQuery.error?.status === 404 ? 'It may have been filled. You can still join the talent pool with your work.' : 'Check your connection and try again.'}
          action={jobQuery.error?.status === 404 ? <Button to={`/careers/apply/${TALENT_POOL}`}>Join the talent pool</Button> : <Button onClick={() => jobQuery.refetch()}>Try again</Button>}
        />
      </div>
    );
  if (done) return <Done result={done} job={job} />;
  if (job?.mine)
    return (
      <div className={f.page}>
        <EmptyState title="You’ve already applied" description={`Your application for ${job.title} is with the team.`} action={<Button to="/account/applications">Track your application</Button>} />
      </div>
    );
  if (job && !job.open)
    return (
      <div className={f.page}>
        <EmptyState
          title="This role has just closed"
          description="Your answers are saved. Join the talent pool instead and we’ll look at your work for the next opening."
          action={<Button to={`/careers/apply/${TALENT_POOL}`}>Join the talent pool</Button>}
        />
      </div>
    );

  const title = talentPool ? 'Join the talent pool' : `Apply: ${job.title}`;
  const uploaded = photos.filter((p) => p.publicId);
  const uploading = photos.some((p) => p.file && !p.publicId && !p.error);
  const failed = photos.filter((p) => p.error);
  const skillOptions = [...new Set([...(job?.skills || []), ...CAREERS.COMMON_SKILLS, ...skills])];
  const isApprentice = job?.type === 'apprenticeship';

  const setField = (key, value) => {
    setDetails((d) => ({ ...d, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const go = (n) => setStep(Math.max(0, Math.min(2, n)));
  const focusFirst = (fe) => requestAnimationFrame(() => document.querySelector(`[name="${Object.keys(fe)[0]}"]`)?.focus());

  function checkDetails() {
    const r = applicantDetailsSchema.safeParse(details);
    // An empty box would coerce to 0 years; ask instead.
    const blankYears = String(details.yearsExperience).trim() === '';
    if (r.success && !blankYears) return r.data;
    const fe = r.success ? {} : fieldErrors(r.error.issues);
    if (blankYears) fe.yearsExperience = 'How many years? Enter 0 if you’re just starting';
    setErrors(fe);
    setStep(0);
    focusFirst(fe);
    return null;
  }

  function checkWork() {
    if (uploading) {
      setErrors({ portfolio: 'Hold on a moment: your photos are still uploading.' });
      setStep(1);
      return null;
    }
    const r = portfolioSchema.safeParse({
      portfolio: uploaded.map((p) => ({ publicId: p.publicId, caption: p.caption })),
      cv: cv?.publicId,
      cvName: cv?.name,
      skills,
      certNo,
    });
    if (r.success) return r.data;
    const fe = fieldErrors(r.error.issues);
    setErrors(fe);
    setStep(1);
    if (fe.portfolio) document.getElementById('portfolio-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return null;
  }

  function next() {
    if (step === 0 && !checkDetails()) return;
    if (step === 1 && !checkWork()) return;
    setErrors({});
    go(step + 1);
  }

  async function submit() {
    const d = checkDetails();
    const w = d && checkWork();
    if (!d || !w) return;
    setBusy(true);
    try {
      const result = await careersApi.apply({ job: jobSlug, details: d, ...w });
      draft.clear();
      setDone(result);
      window.scrollTo({ top: 0 });
      queryClient.invalidateQueries({ queryKey: qk.myApplications });
      if (!talentPool) queryClient.invalidateQueries({ queryKey: qk.job(jobSlug) });
    } catch (err) {
      if (err.code === ERROR_CODES.ALREADY_APPLIED) {
        draft.clear();
        toast.message(err.message);
        navigate('/account/applications');
      } else if (err.code === ERROR_CODES.JOB_CLOSED) {
        toast.error(err.message);
        queryClient.invalidateQueries({ queryKey: qk.job(jobSlug) });
      } else if (err.fields?.portfolio || err.fields?.cv) {
        // Usually photos added on another device before signing in: ask for them again.
        if (err.fields.portfolio) setPhotos([]);
        if (err.fields.cv) setCv(null);
        setErrors({ portfolio: err.fields.portfolio, cv: err.fields.cv });
        go(1);
        toast.error(err.message);
      } else if (err.fields) {
        const fe = Object.fromEntries(Object.entries(err.fields).map(([k, v]) => [k.replace(/^details\./, ''), v]));
        setErrors(fe);
        go(Object.keys(fe).some((k) => k in blankDetails) ? 0 : 1);
      } else {
        toast.error(err.message || 'We couldn’t send your application. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={f.page}>
      <Seo title={title} noindex />
      <header className={f.head}>
        <Button to={talentPool ? '/careers' : `/careers/${jobSlug}`} variant="link" iconLeft={<ArrowLeft size={16} />}>
          {talentPool ? 'Careers' : job.title}
        </Button>
        <h1 className={f.title}>{talentPool ? 'Join the talent pool' : 'Apply'}</h1>
      </header>

      <Stepper steps={STEPS} current={step} onStepClick={(i) => i < step && go(i)} className={f.stepper} />

      <div className={f.layout}>
        <div className={f.panel}>
          {step === 0 && (
            <section aria-labelledby="apply-step" className={f.fields}>
              <h2 id="apply-step" ref={headingRef} tabIndex={-1} className={f.stepTitle}>
                About you
              </h2>
              <Input label="Full name" name="name" value={details.name} onChange={(e) => setField('name', e.target.value)} error={errors.name} autoComplete="name" required />
              <div className={f.grid2}>
                <Input label="Email" name="email" type="email" value={details.email} onChange={(e) => setField('email', e.target.value)} error={errors.email} autoComplete="email" required />
                <Input label="Phone (WhatsApp if you have it)" name="phone" type="tel" value={details.phone} onChange={(e) => setField('phone', e.target.value)} error={errors.phone} autoComplete="tel" required />
              </div>
              <div className={f.grid2}>
                <Input label="Town or city" name="location" value={details.location} onChange={(e) => setField('location', e.target.value)} error={errors.location} autoComplete="address-level2" placeholder="e.g. Kano" required />
                <Input
                  label="Years of sewing or related work"
                  name="yearsExperience"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={60}
                  value={details.yearsExperience}
                  onChange={(e) => setField('yearsExperience', e.target.value)}
                  error={errors.yearsExperience}
                  hint="Paid or not. Sewing for family counts."
                  required
                />
              </div>
              <Textarea
                label={talentPool ? 'What kind of work do you do?' : 'Why this role?'}
                name="coverNote"
                rows={6}
                value={details.coverNote}
                onChange={(e) => setField('coverNote', e.target.value)}
                error={errors.coverNote}
                maxLength={3000}
                placeholder="A few sentences is plenty: what you make, where you’ve worked, what you’d like to do next."
                required
              />
            </section>
          )}

          {step === 1 && (
            <section aria-labelledby="apply-step" className={f.fields}>
              <h2 id="apply-step" ref={headingRef} tabIndex={-1} className={f.stepTitle}>
                Your work
              </h2>

              <div className={s.group}>
                <h3 id="portfolio-title" className={s.groupTitle}>
                  Photos of things you’ve made <span className={s.count}>{uploaded.length} / {CAREERS.MAX_PORTFOLIO}</span>
                </h3>
                <p className={f.hint}>
                  At least {CAREERS.MIN_PORTFOLIO}. Finished pieces in good light are best, plus a close-up of your stitching or an inside seam. They upload as you add them.
                </p>
                <ImageUploader
                  value={photos}
                  onChange={(next) => {
                    setPhotos(next);
                    if (errors.portfolio) setErrors((e) => ({ ...e, portfolio: undefined }));
                  }}
                  maxFiles={CAREERS.MAX_PORTFOLIO}
                  reorderable
                  capture="environment"
                  label="Add photos of your work"
                  hint="JPG, PNG or WebP. Drag to change the order; the first is the one we see first."
                  disabled={busy}
                />
                {errors.portfolio && (
                  <p className={s.error} role="alert">
                    {errors.portfolio}
                  </p>
                )}
                {failed.length > 0 && (
                  <ul className={s.failed} role="alert">
                    {failed.map((p) => (
                      <li key={p.id}>
                        <AlertTriangle size={15} aria-hidden="true" />
                        <span>
                          {p.file?.name || 'A photo'}: {p.error}
                        </span>
                        <Button size="sm" variant="ghost" iconLeft={<RotateCcw size={14} />} onClick={() => setPhotos((all) => all.map((x) => (x.id === p.id ? { ...x, error: null } : x)))}>
                          Retry
                        </Button>
                        <Button size="sm" variant="ghost" iconLeft={<Trash2 size={14} />} onClick={() => setPhotos((all) => all.filter((x) => x.id !== p.id))}>
                          Remove
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                {uploaded.length > 0 && (
                  <details className={s.captions}>
                    <summary>Add captions (optional)</summary>
                    <ol>
                      {photos.map((p, i) =>
                        p.publicId ? (
                          <li key={p.id}>
                            <img src={p.preview || p.url} alt="" />
                            <Input
                              label={`Caption for photo ${i + 1}`}
                              value={p.caption || ''}
                              maxLength={140}
                              placeholder="e.g. Babban riga, hand-embroidered chest"
                              onChange={(e) => setPhotos((all) => all.map((x) => (x.id === p.id ? { ...x, caption: e.target.value } : x)))}
                            />
                          </li>
                        ) : null
                      )}
                    </ol>
                  </details>
                )}
              </div>

              <fieldset className={s.group}>
                <legend className={s.groupTitle}>What can you do?</legend>
                <p className={f.hint}>Tick everything you’re confident doing without help.</p>
                <div className={s.skillGrid}>
                  {skillOptions.map((k) => (
                    <Checkbox
                      key={k}
                      label={k}
                      name="skills"
                      checked={skills.includes(k)}
                      onChange={(e) => {
                        setSkills((all) => (e.target.checked ? [...all, k] : all.filter((x) => x !== k)));
                        if (errors.skills) setErrors((er) => ({ ...er, skills: undefined }));
                      }}
                    />
                  ))}
                </div>
                <AddSkill onAdd={(k) => !skills.includes(k) && setSkills((all) => [...all, k])} />
                {errors.skills && (
                  <p className={s.error} role="alert">
                    {errors.skills}
                  </p>
                )}
              </fieldset>

              <CvField cv={cv} onChange={setCv} error={errors.cv} />

              <CertificateField
                value={certNo}
                onChange={(v) => {
                  setCertNo(v);
                  setCert(null);
                  if (errors.certNo) setErrors((e) => ({ ...e, certNo: undefined }));
                }}
                result={cert}
                onResult={setCert}
                name={details.name}
                error={errors.certNo}
                emphasis={isApprentice}
              />
            </section>
          )}

          {step === 2 && (
            <section aria-labelledby="apply-step" className={f.review}>
              <h2 id="apply-step" ref={headingRef} tabIndex={-1} className={f.stepTitle}>
                Check and send
              </h2>
              <dl className={f.reviewList}>
                <div>
                  <dt>You</dt>
                  <dd>
                    {details.name}, {details.location}
                    <br />
                    <span className={f.muted}>
                      {details.email} · {details.phone} · {details.yearsExperience} {Number(details.yearsExperience) === 1 ? 'year' : 'years'}
                    </span>
                  </dd>
                  <button type="button" className={f.linkBtn} onClick={() => go(0)}>
                    Change
                  </button>
                </div>
                <div>
                  <dt>Your note</dt>
                  <dd className={s.clamp}>{details.coverNote}</dd>
                  <button type="button" className={f.linkBtn} onClick={() => go(0)}>
                    Change
                  </button>
                </div>
                <div>
                  <dt>Portfolio</dt>
                  <dd>
                    <ul className={s.reviewThumbs} aria-label={`${uploaded.length} photos`}>
                      {uploaded.map((p, i) => (
                        <li key={p.id}>
                          <img src={p.preview || p.url} alt={p.caption || `Photo ${i + 1}`} />
                        </li>
                      ))}
                    </ul>
                  </dd>
                  <button type="button" className={f.linkBtn} onClick={() => go(1)}>
                    Change
                  </button>
                </div>
                <div>
                  <dt>Skills</dt>
                  <dd>{skills.join(', ')}</dd>
                  <button type="button" className={f.linkBtn} onClick={() => go(1)}>
                    Change
                  </button>
                </div>
                <div>
                  <dt>CV</dt>
                  <dd>{cv ? cv.name : <span className={f.muted}>None (that’s fine)</span>}</dd>
                  <button type="button" className={f.linkBtn} onClick={() => go(1)}>
                    Change
                  </button>
                </div>
                {certNo && (
                  <div>
                    <dt>Certificate</dt>
                    <dd>
                      {certNo}{' '}
                      {cert?.state === 'verified' && (
                        <Badge tone="success" size="sm" icon={<BadgeCheck size={12} />}>
                          Verified Graduate
                        </Badge>
                      )}
                    </dd>
                    <button type="button" className={f.linkBtn} onClick={() => go(1)}>
                      Change
                    </button>
                  </div>
                )}
              </dl>
              <p className={f.secure}>We only use your details for hiring. Your CV is private to you and the people hiring.</p>
            </section>
          )}

          <div className={f.nav}>
            {step > 0 && (
              <Button variant="ghost" onClick={() => go(step - 1)} disabled={busy}>
                Back
              </Button>
            )}
            {step < 2 ? (
              <Button onClick={next} className={f.navMain} disabled={step === 1 && uploading} iconLeft={step === 1 && uploading ? <Loader2 size={16} className={s.spin} /> : undefined}>
                {step === 1 && uploading ? 'Uploading…' : 'Continue'}
              </Button>
            ) : (
              <Button
                size="lg"
                iconLeft={<Send size={16} />}
                loading={busy}
                className={f.navMain}
                onClick={() => requireAuth(() => submit(), { reason: 'Sign in or create an account so you can follow your application. Everything you’ve entered is kept.' })}
              >
                Send application
              </Button>
            )}
          </div>
          {draft.savedAt && (
            <p className={s.saved} aria-live="polite">
              <Check size={13} aria-hidden="true" /> Saved. You can close this and finish later.
            </p>
          )}
        </div>

        <aside className={s.side} aria-label="Your application">
          <p className={s.sideEyebrow}>{talentPool ? 'Talent pool' : job.department}</p>
          <p className={s.sideTitle}>{talentPool ? 'For future roles' : job.title}</p>
          {!talentPool && (
            <p className={f.muted}>
              {job.typeLabel} · {job.location}
            </p>
          )}
          <ul className={s.checklist}>
            <Tick done={applicantDetailsSchema.safeParse(details).success && String(details.yearsExperience).trim() !== ''}>Your details</Tick>
            <Tick done={uploaded.length >= CAREERS.MIN_PORTFOLIO}>
              {Math.min(uploaded.length, CAREERS.MIN_PORTFOLIO)} of {CAREERS.MIN_PORTFOLIO} photos
            </Tick>
            <Tick done={skills.length > 0}>Your skills</Tick>
          </ul>
        </aside>
      </div>
    </div>
  );
}

function Tick({ done, children }) {
  return (
    <li data-done={done || undefined}>
      <span className={s.tickDot} aria-hidden="true">
        {done && <Check size={12} strokeWidth={3} />}
      </span>
      {children}
      <span className="visually-hidden">{done ? ' (done)' : ' (to do)'}</span>
    </li>
  );
}

function AddSkill({ onAdd }) {
  const [value, setValue] = useState('');
  const add = () => {
    const v = value.trim().slice(0, 60);
    if (v) onAdd(v);
    setValue('');
  };
  return (
    <div className={s.addSkill}>
      <Input
        label="Something else"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add();
          }
        }}
        placeholder="e.g. Cap weaving"
        optional
      />
      <Button variant="secondary" iconLeft={<Plus size={16} />} onClick={add} disabled={!value.trim()}>
        Add
      </Button>
    </div>
  );
}

function CvField({ cv, onChange, error }) {
  const [progress, setProgress] = useState(null);
  const [problem, setProblem] = useState(null);
  const inputRef = useRef(null);

  async function pick(file) {
    if (!file) return;
    setProblem(null);
    if (file.type && file.type !== 'application/pdf') return setProblem('Please choose a PDF. In Word, use File → Save as → PDF.');
    if (file.size > CAREERS.MAX_CV_MB * 1024 * 1024) return setProblem(`That file is over ${CAREERS.MAX_CV_MB} MB. Try saving a smaller PDF.`);
    setProgress(0);
    try {
      const up = await careersApi.uploadCv(file, { onProgress: setProgress });
      onChange(up);
    } catch (err) {
      setProblem(err.message || 'Your CV didn’t upload. Please try again.');
    } finally {
      setProgress(null);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className={s.group}>
      <h3 className={s.groupTitle}>
        CV <span className={s.optional}>optional</span>
      </h3>
      {cv ? (
        <div className={s.cvBox}>
          <FileText size={20} aria-hidden="true" />
          <span className={s.cvName}>{cv.name}</span>
          <Button size="sm" variant="ghost" iconLeft={<Trash2 size={14} />} onClick={() => onChange(null)}>
            Remove
          </Button>
        </div>
      ) : (
        <div className={s.cvBox}>
          <input ref={inputRef} id="cv-file" type="file" accept="application/pdf,.pdf" className="visually-hidden" onChange={(e) => pick(e.target.files?.[0])} />
          <Button variant="secondary" iconLeft={progress !== null ? <Loader2 size={16} className={s.spin} /> : <Upload size={16} />} onClick={() => inputRef.current?.click()} disabled={progress !== null}>
            {progress !== null ? `Uploading ${progress}%` : 'Upload a PDF'}
          </Button>
          <span className={f.muted}>Up to {CAREERS.MAX_CV_MB} MB. No CV? Your photos matter more.</span>
        </div>
      )}
      {(problem || error) && (
        <p className={s.error} role="alert">
          {problem || error}
        </p>
      )}
    </div>
  );
}

function CertificateField({ value, onChange, result, onResult, name, error, emphasis }) {
  const [checking, setChecking] = useState(false);
  const check = async () => {
    const v = value.trim();
    if (!v) return;
    setChecking(true);
    try {
      onResult(await careersApi.checkCertificate({ certNo: v, name: name || undefined }));
    } catch (err) {
      onResult({ state: 'error', message: err.fields?.certNo || err.message });
    } finally {
      setChecking(false);
    }
  };
  const tone = result?.state === 'verified' ? 'ok' : result ? 'warn' : null;
  return (
    <div className={s.group} data-emphasis={emphasis || undefined}>
      <h3 className={s.groupTitle}>
        Studied at the North Wear Academy? <span className={s.optional}>optional</span>
      </h3>
      <p className={f.hint}>Enter the number on your certificate and your application carries a Verified Graduate mark.{emphasis ? ' Graduates are fast-tracked for apprenticeships.' : ''}</p>
      <div className={s.certRow}>
        <Input
          label="Certificate number"
          name="certNo"
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          onBlur={() => value.trim() && !result && check()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              check();
            }
          }}
          placeholder="NWA-2026-0142"
          autoCapitalize="characters"
          spellCheck={false}
          error={error}
        />
        <Button variant="secondary" onClick={check} loading={checking} disabled={!value.trim()}>
          Check
        </Button>
      </div>
      {result && (
        <div className={s.certResult} data-tone={tone} role="status">
          {tone === 'ok' ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertTriangle size={18} aria-hidden="true" />}
          <div>
            <p>{result.message}</p>
            {result.summary?.programme && (
              <p className={f.muted}>
                {result.summary.programme}
                {result.summary.grade ? `, ${result.summary.grade}` : ''} · {result.summary.year}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Done({ result, job }) {
  return (
    <div className={f.page}>
      <Seo title="Application sent" noindex />
      <div className={s.done}>
        <CheckCircle2 size={48} aria-hidden="true" className={s.doneIcon} />
        <h1 className={f.title}>{job ? 'Application sent' : 'You’re in the talent pool'}</h1>
        <p className={s.doneText}>
          {job
            ? `Thank you. A master tailor will look at your work for ${job.title}, usually within a week. We’ve emailed you a copy.`
            : 'Thank you. We’ll look at your work whenever a role opens that fits. We’ve emailed you a copy.'}
        </p>
        {result.verifiedGraduate && (
          <Badge tone="success" icon={<BadgeCheck size={14} />}>
            Verified Graduate
          </Badge>
        )}
        {result.certificate && result.certificate.state !== 'verified' && <p className={s.doneNote}>{result.certificate.message}</p>}
        <div className={s.doneActions}>
          <Button to="/account/applications">Track your application</Button>
          <Button to="/careers" variant="ghost">
            Back to careers
          </Button>
        </div>
      </div>
    </div>
  );
}

function ApplySkeleton() {
  return (
    <div className={f.page} aria-busy="true">
      <Skeleton width={200} height={14} />
      <Skeleton width={220} height={44} style={{ marginTop: 12 }} />
      <div className={f.layout} style={{ marginTop: 24 }}>
        <Skeleton height={380} radius={12} />
        <Skeleton height={220} radius={12} />
      </div>
    </div>
  );
}
