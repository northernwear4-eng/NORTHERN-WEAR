import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookOpen, Link2, MessageCircle } from 'lucide-react';
import { contentApi, qk } from '@/lib/endpoints';
import { articleLd, breadcrumbLd } from '@/lib/seo';
import { siteOrigin } from '@/lib/origin';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Markdown } from '@/components/content/Markdown';
import { Button, EmptyState, Img, Skeleton } from '@/components/ui';
import { PostCard, PostMeta } from './BlogPage';
import s from './content.module.scss';

function PostSkeleton() {
  return (
    <div className={s.article} aria-busy="true">
      <div className={s.articleHead}>
        <Skeleton width={180} height={14} style={{ margin: '0 auto' }} />
        <Skeleton height={56} style={{ marginTop: 16 }} />
        <Skeleton width="70%" height={22} style={{ margin: '16px auto 0' }} />
      </div>
      <div className={s.cover}>
        <Skeleton style={{ aspectRatio: '16 / 9' }} radius={12} />
      </div>
      <div className={s.prose}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={18} style={{ marginBottom: 14 }} />
        ))}
      </div>
    </div>
  );
}

export default function PostPage() {
  const { slug } = useParams();
  const { data: post, isLoading, isError, error, refetch } = useQuery({ queryKey: qk.post(slug), queryFn: () => contentApi.post(slug), staleTime: 2 * 60_000 });

  if (isLoading) return <PostSkeleton />;
  if (isError) {
    const missing = error?.status === 404;
    return (
      <div className={s.section}>
        <Seo title="Journal" noindex />
        <EmptyState
          icon={<BookOpen />}
          title={missing ? 'We couldn’t find that story' : 'Something went wrong'}
          description={missing ? 'It may have been moved. The rest of the journal is a click away.' : 'Check your connection and try again.'}
          action={missing ? <Button to="/blog">Back to the journal</Button> : <Button onClick={() => refetch()}>Try again</Button>}
        />
      </div>
    );
  }

  // The canonical address, so the prerendered page and the live one agree on it.
  const url = `${siteOrigin()}/blog/${post.slug}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied');
    } catch {
      toast('Copy this link', { description: url });
    }
  };

  return (
    <article className={s.article}>
      <Seo title={post.title} description={post.excerpt} image={post.coverImage} type="article" jsonLd={[articleLd(post), breadcrumbLd([['Journal', '/blog'], [post.title]])]} />

      <header className={s.articleHead}>
        <nav className={s.crumbs} aria-label="Breadcrumb">
          <PrefetchLink to="/blog">Journal</PrefetchLink>
          {post.tags?.[0] && (
            <>
              <span aria-hidden="true">/</span>
              <PrefetchLink to={`/blog?tag=${encodeURIComponent(post.tags[0])}`}>{post.tags[0]}</PrefetchLink>
            </>
          )}
        </nav>
        <h1 className={s.title}>{post.title}</h1>
        <p className={s.lead}>{post.excerpt}</p>
        <div style={{ marginTop: 'var(--s-4)' }}>
          <PostMeta post={post} />
          {post.author?.name && <p className={s.muted}>By {post.author.name}</p>}
        </div>
      </header>

      <div className={s.cover}>
        <Img src={post.coverImage} alt={post.coverAlt} ratio={16 / 9} sizes="(min-width: 1120px) 1120px, 100vw" priority />
      </div>

      <Markdown className={s.prose}>{post.body}</Markdown>

      <footer className={s.articleFoot}>
        {post.tags?.length > 0 && (
          <ul className={s.tagList} aria-label="Topics">
            {post.tags.map((t) => (
              <li key={t}>
                <PrefetchLink to={`/blog?tag=${encodeURIComponent(t)}`}>{t}</PrefetchLink>
              </li>
            ))}
          </ul>
        )}
        <div className={s.share}>
          <Button size="sm" variant="secondary" href={`https://wa.me/?text=${encodeURIComponent(`${post.title} ${url}`)}`} target="_blank" rel="noreferrer" iconLeft={<MessageCircle size={15} />}>
            Share on WhatsApp
          </Button>
          <Button size="sm" variant="ghost" onClick={copy} iconLeft={<Link2 size={15} />}>
            Copy link
          </Button>
        </div>
      </footer>

      {post.more?.length > 0 && (
        <section className={s.section} aria-labelledby="more-title">
          <h2 id="more-title" className={s.sectionTitle}>
            Keep reading
          </h2>
          <div className={s.grid} style={{ paddingTop: 0, paddingInline: 0 }}>
            {post.more.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
