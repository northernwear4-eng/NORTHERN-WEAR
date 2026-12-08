import { useQuery } from '@tanstack/react-query';
import { Briefcase } from 'lucide-react';
import { careersApi, qk } from '@/lib/endpoints';
import { Seo } from '@/components/layout/Seo';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import { ApplicationCard } from '@/components/careers/ApplicationCard';
import shop from './shop.module.scss';
import s from './applications.module.scss';

export default function ApplicationsPage() {
  // Stages move when the team acts, so check again now and then while the page is open.
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.myApplications, queryFn: careersApi.mine, refetchInterval: 60_000 });

  return (
    <div>
      <Seo title="Applications" noindex />
      <header className={shop.head}>
        <div>
          <p className={shop.eyebrow}>Careers</p>
          <h1 className={shop.title}>Applications</h1>
          <p className={shop.intro}>Where each application stands. We email you whenever it moves.</p>
        </div>
      </header>

      {isLoading && (
        <div className={s.list}>
          <Skeleton height={220} radius={12} />
        </div>
      )}
      {isError && <EmptyState title="We couldn’t load your applications" action={<Button onClick={() => refetch()}>Try again</Button>} />}
      {data && !data.length && (
        <EmptyState
          icon={<Briefcase size={28} />}
          title="No applications yet"
          description="When you apply for a role at North Wear, you can follow every step here."
          action={<Button to="/careers">See open roles</Button>}
        />
      )}
      {data?.length > 0 && (
        <ul className={s.list}>
          {data.map((a) => (
            <ApplicationCard key={a.id} a={a} />
          ))}
        </ul>
      )}
    </div>
  );
}
