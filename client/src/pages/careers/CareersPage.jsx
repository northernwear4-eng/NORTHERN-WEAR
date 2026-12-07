import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, Banknote, BookOpenCheck, HeartPulse, MapPin, Moon, Search, Soup, Sparkles, X } from 'lucide-react';
import { JOB_TYPE_LABELS } from '@northwear/shared/constants';
import { careersApi, qk } from '@/lib/endpoints';
import { closesText, TALENT_POOL } from '@/lib/careers';
import { photos } from '@/config/photos';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, EmptyState, Img, Select, Skeleton } from '@/components/ui';
import s from './careers.module.scss';

const BENEFITS = [
  { icon: Banknote, title: 'Paid on the 25th, every month', text: 'Salaries go out on time, by transfer, with a payslip. Piece-rate embroiderers are paid weekly.' },
  { icon: Soup, title: 'Lunch at the workshop', text: 'A hot meal every working day. Nobody does good collar work hungry.' },
  { icon: HeartPulse, title: 'Health cover', text: 'HMO cover for you after three months, and for your spouse and children after a year.' },
  { icon: Moon, title: 'Time for Sallah and Christmas', text: 'Paid leave for both Eids and Christmas, on top of 15 days a year to take when you like.' },
  { icon: BookOpenCheck, title: 'Free Academy courses', text: 'Any programme at the North Wear Academy, free, once you’ve been with us six months.' },
  { icon: Sparkles, title: 'Your name on your work', text: 'Every robe carries a tag with the name of the tailor who cut it. Clients ask for people by name.' },
];

const CULTURE = [
  { src: photos.workshop, alt: 'A tailor sewing at his station in the North Wear workshop', caption: 'The bench: eleven machines, good light, and the radio on Freedom FM.' },
  { src: photos.cuttingTable, alt: 'A woman cutting fabric on a long table', caption: 'The cutting table, where every robe starts from the client’s own pattern.' },
  { src: photos.academyDetail, alt: 'Close-up of hand embroidery under a lamp', caption: 'Hand embroidery, done in-house or from our embroiderers’ own studios.' },
];

export default function CareersPage() {
  const [params, setParams] = useSearchParams();
  const filters = { department: params.get('department') || '', type: params.get('type') || '', location: params.get('location') || '' };
  const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
  const { data, isLoading, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: qk.jobs(query),
    queryFn: () => careersApi.jobs(query),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const anyFilter = Object.values(filters).some(Boolean);
  const facetOptions = (key, label = (v) => v) => (data?.facets?.[key] || []).map((f) => ({ value: f.value, label: `${label(f.value)} (${f.count})` }));

  return (
    <div className={s.page}>
      <Seo title="Careers" description="Work at North Wear in Kano: master tailors, embroiderers and stylists. Apply with photos of your work." image={photos.careers} />

      <section className={s.hero}>
        <div className={s.heroCopy}>
          <p className={s.eyebrow}>Careers at North Wear</p>
          <h1 className={s.heroTitle}>Make clothes people remember</h1>
          <p className={s.lead}>
            We’re a workshop of tailors, embroiderers and stylists on Zoo Road, Kano. We hire for skill and care, not certificates, so the first thing
            we’ll ask to see is your work.
          </p>
          <div className={s.heroActions}>
            <Button href="#roles" iconRight={<ArrowRight size={16} />}>
              See open roles{data ? ` (${data.total})` : ''}
            </Button>
            <Button to={`/careers/apply/${TALENT_POOL}`} variant="secondary">
              Join the talent pool
            </Button>
          </div>
        </div>
        <div className={s.heroArt}>
          <Img src={photos.careers} alt="Two women sewing together in the North Wear workshop" ratio={4 / 5} sizes="(min-width: 1024px) 40vw, 100vw" priority />
        </div>
      </section>

      <section className={s.section} aria-labelledby="culture-title">
        <div className={s.sectionHead}>
          <h2 id="culture-title" className={s.sectionTitle}>
            How we work
          </h2>
          <p className={s.sectionLead}>Twenty-three of us, and every one can sew a button properly.</p>
        </div>
        <div className={s.cultureGrid}>
          <div className={s.cultureCopy}>
            <p>
              Most of the team started at a family machine. Some came through our Academy, some from the market tailors on Kofar Mata, one from a bank. What
              they share is that they finish things properly: the inside seam as neat as the outside.
            </p>
            <p>
              Days start at eight with tea. Master tailors each run a bench of three or four, and every piece is checked by someone other than the person who
              sewed it before it goes to the client. On Fridays we close for Jumu’ah and open again at half past two.
            </p>
          </div>
          {CULTURE.map((c) => (
            <figure key={c.src} className={s.cultureFig}>
              <Img src={c.src} alt={c.alt} ratio={4 / 5} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 100vw" />
              <figcaption>{c.caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className={s.section} aria-labelledby="benefits-title">
        <div className={s.sectionHead}>
          <h2 id="benefits-title" className={s.sectionTitle}>
            What you get
          </h2>
        </div>
        <ul className={s.benefits}>
          {BENEFITS.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon size={20} aria-hidden="true" className={s.benefitIcon} />
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.section} id="roles" aria-labelledby="roles-title">
        <div className={s.sectionHead}>
          <h2 id="roles-title" className={s.sectionTitle}>
            Open roles
          </h2>
          {data && (
            <p className={s.sectionLead} aria-live="polite">
              {anyFilter ? `${data.jobs.length} of ${data.total} roles` : `${data.total} ${data.total === 1 ? 'role' : 'roles'} open`}
            </p>
          )}
        </div>

        <div className={s.filters} role="group" aria-label="Filter roles">
          <Select label="Team" value={filters.department} onChange={(e) => setFilter('department', e.target.value)} placeholder="All teams" options={facetOptions('department')} />
          <Select label="Type" value={filters.type} onChange={(e) => setFilter('type', e.target.value)} placeholder="Any type" options={facetOptions('type', (v) => JOB_TYPE_LABELS[v] || v)} />
          <Select label="Location" value={filters.location} onChange={(e) => setFilter('location', e.target.value)} placeholder="Anywhere" options={facetOptions('location')} />
          {anyFilter && (
            <Button variant="ghost" iconLeft={<X size={16} />} onClick={() => setParams(new URLSearchParams(), { replace: true, preventScrollReset: true })} className={s.clear}>
              Clear
            </Button>
          )}
        </div>

        {isLoading && (
          <div className={s.roles}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={120} radius={12} />
            ))}
          </div>
        )}
        {isError && <EmptyState title="We couldn’t load the roles" description="Check your connection and try again." action={<Button onClick={() => refetch()}>Try again</Button>} />}
        {data && data.jobs.length === 0 && (
          <EmptyState
            icon={<Search />}
            title={anyFilter ? 'Nothing matches those filters' : 'No open roles right now'}
            description={anyFilter ? 'Try another team or type, or join the talent pool and we’ll contact you when something fits.' : 'Join the talent pool with photos of your work and we’ll get in touch when a place opens.'}
            action={<Button to={`/careers/apply/${TALENT_POOL}`}>Join the talent pool</Button>}
          />
        )}
        {data && data.jobs.length > 0 && (
          <ul className={s.roles} aria-busy={isPlaceholderData || undefined}>
            {data.jobs.map((j) => (
              <RoleRow key={j.id} job={j} />
            ))}
          </ul>
        )}
      </section>

      <section className={s.band} aria-labelledby="apprentice-title">
        <div className={s.bandInner}>
          <div className={s.bandArt}>
            <Img src={photos.academy} alt="Apprentices learning at sewing machines" ratio={3 / 2} sizes="(min-width: 1024px) 40vw, 100vw" />
          </div>
          <div>
            <p className={s.bandEyebrow}>Apprenticeships</p>
            <h2 id="apprentice-title" className={s.bandTitle}>
              Learn the trade at our bench
            </h2>
            <p className={s.bandText}>
              Not ready for a role yet? Our apprentices pay a fee to spend twelve months beside our master tailors, starting on pressing and buttonholes and
              finishing by cutting their own kaftans. Pay in parts; Academy graduates go straight in.
            </p>
            <Button to="/careers/apprenticeship" variant="light" iconRight={<ArrowRight size={16} />}>
              How the apprenticeship works
            </Button>
          </div>
        </div>
      </section>

      <section className={s.pool} aria-labelledby="pool-title">
        <h2 id="pool-title" className={s.poolTitle}>
          Don’t see your role?
        </h2>
        <p className={s.poolText}>Send us photos of your work anyway. We read every one, and the talent pool is the first place we look when we’re hiring.</p>
        <Button to={`/careers/apply/${TALENT_POOL}`} variant="secondary">
          Join the talent pool
        </Button>
      </section>
    </div>
  );
}

function RoleRow({ job }) {
  const to = `/careers/${job.slug}`;
  const closes = closesText(job.closesAt);
  return (
    <li className={s.role}>
      <div className={s.roleMain}>
        <p className={s.roleMeta}>
          {job.department} · {job.typeLabel}
          {job.isNew && (
            <Badge tone="gold" size="sm" className={s.newBadge}>
              New
            </Badge>
          )}
        </p>
        <h3 className={s.roleTitle}>
          <PrefetchLink to={to}>{job.title}</PrefetchLink>
        </h3>
        <p className={s.roleSummary}>{job.summary}</p>
      </div>
      <dl className={s.roleFacts}>
        <div>
          <dt className="visually-hidden">Location</dt>
          <dd>
            <MapPin size={14} aria-hidden="true" /> {job.location}
          </dd>
        </div>
        {job.salaryRange && (
          <div>
            <dt className="visually-hidden">Pay</dt>
            <dd>{job.salaryRange}</dd>
          </div>
        )}
        {closes && (
          <div>
            <dt className="visually-hidden">Deadline</dt>
            <dd className={s.muted} suppressHydrationWarning>
              {closes}
            </dd>
          </div>
        )}
      </dl>
      <ArrowRight size={20} aria-hidden="true" className={s.roleArrow} />
    </li>
  );
}
