import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, SearchX, ShieldAlert, Search } from 'lucide-react';
import { academyApi, qk } from '@/lib/endpoints';
import { cohortDates, longDate } from '@/lib/academy';
import { Seo } from '@/components/layout/Seo';
import { Button, Input, Skeleton } from '@/components/ui';
import s from './enrol.module.scss';

const PATTERN = /^[A-Z]{2,5}-\d{4}-\d{3,6}$/;

/** Public: anyone can check a certificate number. The QR on every certificate opens this page. */
export default function VerifyPage() {
  const { certificateId = '' } = useParams();
  const navigate = useNavigate();
  const certNo = decodeURIComponent(certificateId).trim().toUpperCase();
  const [value, setValue] = useState(certNo);
  const [formError, setFormError] = useState(null);
  useEffect(() => setValue(certNo), [certNo]);

  const valid = PATTERN.test(certNo);
  const { data, isLoading, isError, error } = useQuery({
    queryKey: qk.verify(certNo),
    queryFn: () => academyApi.verify(certNo),
    enabled: valid,
    retry: (n, err) => err?.status >= 500 && n < 2,
    staleTime: 60_000,
  });

  const submit = (e) => {
    e.preventDefault();
    const v = value.trim().toUpperCase();
    if (!PATTERN.test(v)) return setFormError('Certificate numbers look like NWA-2026-0142');
    setFormError(null);
    navigate(`/verify/${encodeURIComponent(v)}`);
  };

  return (
    <div className={s.verify}>
      <Seo title={certNo ? `Certificate ${certNo}` : 'Verify a certificate'} description="Check that a North Wear Academy certificate is genuine." noindex={!!certNo} />
      <p className={s.doneEyebrow} style={{ marginTop: 0 }}>
        North Wear Academy
      </p>
      <h1 className={s.title}>Verify a certificate</h1>
      <form className={s.verifyForm} onSubmit={submit} role="search" noValidate>
        <Input label="Certificate number" value={value} onChange={(e) => setValue(e.target.value)} error={formError} placeholder="NWA-2026-0142" autoCapitalize="characters" spellCheck={false} />
        <Button type="submit" iconLeft={<Search size={16} />}>
          Check
        </Button>
      </form>

      {certNo && !valid && <Result tone="missing" icon={SearchX} title="That isn’t a certificate number" note="Certificate numbers look like NWA-2026-0142. Check the bottom-left corner of the certificate." />}
      {valid && isLoading && <Skeleton height={280} radius={12} />}
      {valid && isError && error?.status === 404 && (
        <Result tone="missing" icon={SearchX} title={`No certificate has the number ${certNo}`} note="Check for typos. If it was issued recently and you still can’t find it, contact us and we’ll confirm by hand." />
      )}
      {valid && isError && error?.status === 429 && <Result tone="missing" icon={ShieldAlert} title="Too many checks from this device" note={error.message} />}
      {valid && isError && ![404, 429].includes(error?.status) && <Result tone="missing" icon={ShieldAlert} title="We couldn’t check right now" note="Please try again in a moment." />}
      {data && (
        <Result
          tone={data.status}
          icon={data.status === 'valid' ? BadgeCheck : ShieldAlert}
          title={data.status === 'valid' ? 'Valid certificate' : 'This certificate has been revoked'}
        >
          <p className={s.resultName}>{data.name}</p>
          <dl className={s.resultList}>
            <div>
              <dt>Programme</dt>
              <dd>{data.programme}</dd>
            </div>
            <div>
              <dt>Cohort</dt>
              <dd>
                {data.cohort}
                {data.startDate ? ` · ${cohortDates(data)}` : ''}
              </dd>
            </div>
            <div>
              <dt>Grade</dt>
              <dd>{data.grade}</dd>
            </div>
            <div>
              <dt>Issued</dt>
              <dd>{longDate(data.issuedAt)}</dd>
            </div>
            <div>
              <dt>Number</dt>
              <dd>{data.certNo}</dd>
            </div>
            {data.status === 'revoked' && (
              <div>
                <dt>Revoked</dt>
                <dd>
                  {longDate(data.revokedAt)}
                  {data.revokedReason ? `: ${data.revokedReason}` : ''}
                </dd>
              </div>
            )}
          </dl>
          <p className={s.resultNote}>Checked {longDate(new Date())}. This page is the official record; a printed copy can be checked here at any time.</p>
        </Result>
      )}
    </div>
  );
}

function Result({ tone, icon: Icon, title, note, children }) {
  return (
    <section className={s.result} aria-live="polite">
      <p className={s.resultHead} data-tone={tone}>
        <Icon size={22} aria-hidden="true" /> {title}
      </p>
      <div className={s.resultBody}>
        {children}
        {note && <p className={s.resultNote}>{note}</p>}
      </div>
    </section>
  );
}
