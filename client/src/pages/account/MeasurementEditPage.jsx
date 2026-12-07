import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { measurementsApi, qk } from '@/lib/endpoints';
import { Seo } from '@/components/layout/Seo';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { MeasurementWizard } from '@/components/measure/MeasurementWizard';
import s from './shop.module.scss';

/** /account/measurements/new and /account/measurements/:id */
export default function MeasurementEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: profiles, isLoading } = useQuery({ queryKey: qk.measurements, queryFn: measurementsApi.list, enabled: !!id });
  const profile = id ? profiles?.find((p) => p.id === id) : null;
  const back = () => navigate('/account/measurements');

  let body;
  if (id && isLoading) body = <Skeleton height={480} radius={12} />;
  else if (id && !profile) body = <EmptyState title="We couldn’t find that profile" description="It may have been deleted." action={<Button to="/account/measurements">Back to measurements</Button>} />;
  else
    body = (
      <MeasurementWizard
        key={id || 'new'}
        initial={profile || undefined}
        draftKey={`measurements:${id || 'new'}`}
        onCancel={back}
        onSaved={() => {
          qc.invalidateQueries({ queryKey: qk.measurements });
          qc.invalidateQueries({ queryKey: qk.checkout });
          back();
        }}
      />
    );

  return (
    <>
      <Seo title={profile ? `Edit ${profile.label}` : 'New measurements'} noindex />
      <PrefetchLink to="/account/measurements" className={s.back}>
        <ArrowLeft size={16} aria-hidden="true" /> All measurements
      </PrefetchLink>
      {body}
    </>
  );
}
