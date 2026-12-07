import { Skeleton } from '@/components/ui/Skeleton';

export function StudioSkeleton() {
  return (
    <div style={{ display: 'grid', gap: 16, padding: '8px 0' }} aria-busy="true" aria-label="Loading the studio">
      <Skeleton height={14} width="40%" />
      <Skeleton height={320} radius={12} />
      <Skeleton height={44} radius={6} />
    </div>
  );
}
