import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import { contentApi, qk } from '@/lib/endpoints';
import { formatDate } from '@/lib/format';
import { photos } from '@/config/photos';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button, EmptyState, Img, Skeleton } from '@/components/ui';
import s from './content.module.scss';

const LIMIT = 9;

export function PostMeta({ post }) {
  return (
    <p className={s.meta}>
      <span>{formatDate(post.publishedAt, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
      <span aria-hidden="true">·</span>
      <span>{post.readMinutes} min read</span>
      {post.tags?.[0] && (
        <>
          <span aria-hidden="true">·</span>
          <span>{post.tags[0]}</span>
        </>
      )}
    </p>
  );
}

export function PostCard({ post }) {
  return (
    <article className={s.card}>
      <div className={s.cardArt}>
        <Img src={post.coverImage} alt={post.coverAlt} ratio={4 / 3} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" />
      </div>
      <PostMeta post={post} />
      <h3 className={s.cardTitle}>
        <PrefetchLink to={`/blog/${post.slug}`}>{post.title}</PrefetchLink>
      </h3>
      <p className={s.cardExcerpt}>{post.excerpt}</p>
    </article>
  );
}

function GridSkeleton() {
  return (
    <div className={s.grid}>
      {[0, 1, 2].map((i) => (
        <div key={i} className={s.card}>
          <Skeleton style={{ aspectRatio: '4 / 3' }} radius={12} />
          <Skeleton width="40%" height={14} />
          <Skeleton width="85%" height={28} />
          <Skeleton height={48} />
        </div>
      ))}
    </div>
  );
}

export default function BlogPage() {
  const [params, setParams] = useSearchParams();
  const tag = params.get('tag') || '';
  const list = useInfiniteQuery({
    queryKey: qk.posts({ tag }),
    queryFn: ({ pageParam }) => contentApi.posts({ tag: tag || undefined, page: pageParam, limit: LIMIT }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.page < last.meta.pages ? last.meta.page + 1 : undefined),
    staleTime: 2 * 60_000,
  });

  const posts = list.data?.pages.flatMap((p) => p.data.items) || [];
  const tags = list.data?.pages[0]?.data.tags || [];
  const [first, ...rest] = posts;
  const pickTag = (t) => {
    const next = new URLSearchParams(params);
    if (t && t !== tag) next.set('tag', t);
    else next.delete('tag');
    setParams(next, { replace: true, preventScrollReset: true });
  };

  return (
    <div className={s.page}>
      <Seo title={tag ? `${tag} · Journal` : 'Journal'} description="Notes from the workshop: fabric, fit and the people who wear our clothes." image={photos.cutting} />

      <header className={s.head}>
        <p className={s.eyebrow}>Journal</p>
        <h1 className={s.title}>Notes from the workshop</h1>
        <p className={s.lead}>How we cut, what we’re making, and the people who wear it.</p>
      </header>

      {tags.length > 1 && (
        <div className={s.tags}>
          <div className={s.chips} role="group" aria-label="Filter stories by topic">
            <button type="button" className={s.chip} aria-pressed={!tag} onClick={() => pickTag('')}>
              All stories
            </button>
            {tags.map((t) => (
              <button key={t.tag} type="button" className={s.chip} aria-pressed={tag === t.tag} onClick={() => pickTag(t.tag)}>
                {t.tag}
              </button>
            ))}
          </div>
        </div>
      )}

      {list.isLoading && (
        <>
          <div className={s.featured}>
            <Skeleton style={{ aspectRatio: '3 / 2' }} radius={12} />
            <div>
              <Skeleton width="30%" height={14} />
              <Skeleton width="90%" height={44} style={{ marginTop: 12 }} />
              <Skeleton height={60} style={{ marginTop: 12 }} />
            </div>
          </div>
          <GridSkeleton />
        </>
      )}
      {list.isError && (
        <div className={s.section}>
          <EmptyState title="We couldn’t load the journal" description="Check your connection and try again." action={<Button onClick={() => list.refetch()}>Try again</Button>} />
        </div>
      )}
      {list.data && !first && (
        <div className={s.section}>
          <EmptyState icon={<BookOpen />} title={tag ? `No stories about ${tag} yet` : 'The first story is on its way'} action={tag ? <Button onClick={() => pickTag('')}>See every story</Button> : <Button to="/collections">Browse the collections</Button>} />
        </div>
      )}

      {first && (
        <PrefetchLink to={`/blog/${first.slug}`} className={s.featured}>
          <div className={s.featuredArt}>
            <Img src={first.coverImage} alt={first.coverAlt} ratio={3 / 2} sizes="(min-width: 1024px) 56vw, 100vw" priority />
          </div>
          <div>
            <PostMeta post={first} />
            <h2 className={`${s.featuredTitle} ${s.cardTitle}`}>{first.title}</h2>
            <p className={s.lead}>{first.excerpt}</p>
          </div>
        </PrefetchLink>
      )}

      {rest.length > 0 && (
        <section aria-label="More stories">
          <div className={s.grid}>
            {rest.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        </section>
      )}
      {list.isFetchingNextPage && <GridSkeleton />}
      {list.hasNextPage && !list.isFetchingNextPage && (
        <div className={s.more}>
          <Button variant="secondary" onClick={() => list.fetchNextPage()}>
            More stories
          </Button>
        </div>
      )}
    </div>
  );
}
