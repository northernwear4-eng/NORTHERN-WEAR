import { Fragment, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { FAQ_TOPICS, FAQ_TOPIC_LABELS } from '@northwear/shared/constants';
import { contentApi, qk } from '@/lib/endpoints';
import { faqLd } from '@/lib/seo';
import { Seo } from '@/components/layout/Seo';
import { Button, EmptyState, Input, Skeleton } from '@/components/ui';
import s from './content.module.scss';

/** Wraps each match of `q` in <mark>, case-insensitively. */
function Highlight({ text, q }) {
  if (!q) return text;
  const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig'));
  return parts.map((p, i) => (p.toLowerCase() === q.toLowerCase() ? <mark key={i}>{p}</mark> : <Fragment key={i}>{p}</Fragment>));
}

export default function FaqPage() {
  const [params, setParams] = useSearchParams();
  const topic = params.get('topic') || '';
  const [q, setQ] = useState('');
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.faqs(), queryFn: () => contentApi.faqs(), staleTime: 5 * 60_000 });

  const topics = useMemo(() => FAQ_TOPICS.values.filter((t) => data?.some((f) => f.topic === t)), [data]);
  const needle = q.trim().toLowerCase();
  const shown = useMemo(
    () => (data || []).filter((f) => (!topic || f.topic === topic) && (!needle || `${f.question} ${f.answer}`.toLowerCase().includes(needle))),
    [data, topic, needle]
  );
  const groups = topics.map((t) => [t, shown.filter((f) => f.topic === t)]).filter(([, list]) => list.length);

  const pickTopic = (t) => {
    const next = new URLSearchParams(params);
    if (t && t !== topic) next.set('topic', t);
    else next.delete('topic');
    setParams(next, { replace: true, preventScrollReset: true });
  };

  return (
    <div className={s.page}>
      <Seo title="Questions & answers" description="Orders, measurements, delivery, payments, the AI try-on and the Academy." jsonLd={faqLd(data)} />

      <header className={s.head}>
        <p className={s.eyebrow}>Help</p>
        <h1 className={s.title}>Questions & answers</h1>
        <p className={s.lead}>The things people ask us most at the counter. If yours isn’t here, write to us and a person will answer.</p>
      </header>

      <div className={s.faqTools}>
        <Input label="Search the answers" type="search" value={q} onChange={(e) => setQ(e.target.value)} prefix={<Search size={16} aria-hidden="true" />} placeholder="e.g. deposit, delivery, photo" />
        {topics.length > 1 && (
          <div className={s.chips} role="group" aria-label="Filter by topic">
            <button type="button" className={s.chip} aria-pressed={!topic} onClick={() => pickTopic('')}>
              All
            </button>
            {topics.map((t) => (
              <button key={t} type="button" className={s.chip} aria-pressed={topic === t} onClick={() => pickTopic(t)}>
                {FAQ_TOPIC_LABELS[t]}
              </button>
            ))}
          </div>
        )}
      </div>

      {isLoading && (
        <div className={s.faqGroups}>
          <div className={s.faqGroup}>
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} height={56} />
            ))}
          </div>
        </div>
      )}
      {isError && (
        <div className={s.section}>
          <EmptyState title="We couldn’t load the answers" description="Check your connection and try again." action={<Button onClick={() => refetch()}>Try again</Button>} />
        </div>
      )}
      {data && !groups.length && (
        <div className={s.section}>
          <EmptyState
            icon={<Search />}
            title="Nothing matches that"
            description="Try a different word, or ask us directly."
            action={
              <Button variant="secondary" onClick={() => (setQ(''), pickTopic(''))}>
                Clear the search
              </Button>
            }
          />
        </div>
      )}
      {groups.length > 0 && (
        <div className={s.faqGroups}>
          {groups.length > 1 && (
            <nav className={s.faqNav} aria-label="Topics on this page">
              {groups.map(([t]) => (
                <a key={t} href={`#faq-${t}`}>
                  {FAQ_TOPIC_LABELS[t]}
                </a>
              ))}
            </nav>
          )}
          {groups.map(([t, list]) => (
            <section key={t} id={`faq-${t}`} className={s.faqGroup} aria-labelledby={`faq-${t}-title`}>
              <h2 id={`faq-${t}-title`}>{FAQ_TOPIC_LABELS[t]}</h2>
              <div className={s.faqList}>
                {list.map((f) => (
                  // Open while searching, so the matching words are visible.
                  <details key={f._id || f.question} open={!!needle || undefined}>
                    <summary>
                      <span>
                        <Highlight text={f.question} q={needle} />
                      </span>
                    </summary>
                    <p>
                      <Highlight text={f.answer} q={needle} />
                    </p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <div className={s.askBox}>
        <div>
          <div>
            <h2>Still wondering?</h2>
            <p>Send us your question. We usually reply within a working day.</p>
          </div>
          <Button to="/contact">Ask us</Button>
        </div>
      </div>
    </div>
  );
}
