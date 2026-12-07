import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Award, Download, ExternalLink, Linkedin } from 'lucide-react';
import { learnApi, qk } from '@/lib/endpoints';
import { cohortDates, linkedInCertUrl, longDate } from '@/lib/academy';
import { Seo } from '@/components/layout/Seo';
import { Badge, Button, EmptyState, Skeleton } from '@/components/ui';
import shop from './shop.module.scss';
import s from './learning.module.scss';

export default function CertificatesPage() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.myCertificates, queryFn: learnApi.certificates });

  return (
    <div>
      <Seo title="Certificates" noindex />
      <header className={shop.head}>
        <div>
          <p className={shop.eyebrow}>Academy</p>
          <h1 className={shop.title}>Certificates</h1>
          <p className={shop.intro}>Each one has a number and a public page, so an employer can check it in seconds.</p>
        </div>
      </header>

      {isLoading && <Skeleton height={200} radius={12} />}
      {isError && <EmptyState title="We couldn’t load your certificates" action={<Button onClick={() => refetch()}>Try again</Button>} />}
      {data && !data.length && (
        <EmptyState
          icon={<Award size={28} />}
          title="No certificates yet"
          description="Finish a programme and your certificate appears here automatically, ready to download and share."
          action={<Button to="/account/learning">My courses</Button>}
        />
      )}
      {data?.length > 0 && (
        <ul className={s.certs}>
          {data.map((c) => (
            <CertRow key={c.id} c={c} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CertRow({ c }) {
  const [busy, setBusy] = useState(false);
  const valid = c.status === 'valid';
  return (
    <li className={s.cert} data-revoked={!valid || undefined}>
      <span className={s.seal} aria-hidden="true">
        <Award size={22} />
      </span>
      <div className={s.certBody}>
        <h2 className={s.name}>{c.programme}</h2>
        <p className={s.meta}>
          {c.cohort} · {cohortDates(c)} · <strong>{c.grade}</strong>
        </p>
        <p className={s.meta}>
          {c.certNo} · issued {longDate(c.issuedAt)} {!valid && <Badge tone="outline" size="sm">Revoked</Badge>}
        </p>
        {!valid && c.revokedReason && <p className={s.meta}>{c.revokedReason}</p>}
      </div>
      {valid && (
        <div className={s.certActions}>
          <Button
            size="sm"
            iconLeft={<Download size={15} />}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await learnApi.certificatePdf(c.certNo);
              } catch (err) {
                toast.error(err.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            PDF
          </Button>
          <Button size="sm" variant="secondary" href={linkedInCertUrl(c)} target="_blank" rel="noreferrer" iconLeft={<Linkedin size={15} />}>
            LinkedIn
          </Button>
          <Button size="sm" variant="ghost" href={`/verify/${c.certNo}`} target="_blank" rel="noreferrer" iconLeft={<ExternalLink size={15} />}>
            Verify page
          </Button>
        </div>
      )}
    </li>
  );
}
