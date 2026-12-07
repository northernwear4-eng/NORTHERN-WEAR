import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useFormContext, useWatch } from 'react-hook-form';
import { ExternalLink } from 'lucide-react';
import { HOME_SECTIONS, HOME_SECTION_LABELS } from '@northwear/shared/constants';
import { adminSiteApi, qk } from '@/lib/endpoints';
import { Seo } from '@/components/layout/Seo';
import { Button, Checkbox, EmptyState, Input, Skeleton, Tabs, Textarea } from '@/components/ui';
import { SettingCard, err, useSettings } from './shared';
import { HomePhotos } from './HomePhotosAdmin';
import a from '../admin.module.scss';
import s from './site.module.scss';

const JournalAdmin = lazy(() => import('./JournalAdmin'));
const OrderedContent = lazy(() => import('./OrderedContent'));
const MessagesInbox = lazy(() => import('./MessagesInbox'));

/* ── Home page wording ── */
function HomeFields() {
  const { register, formState, control } = useFormContext();
  const e = formState.errors;
  const enabled = useWatch({ control, name: 'value.announcement.enabled' });
  const text = useWatch({ control, name: 'value.announcement.text' });
  return (
    <>
      <fieldset className={s.fieldset}>
        <legend>Announcement bar</legend>
        <Checkbox label="Show the bar across the top of every page" {...register('value.announcement.enabled')} />
        {enabled && (
          <>
            <div className={s.announcePreview} aria-hidden="true">
              {text || 'Your announcement'}
            </div>
            <Textarea label="Message" rows={2} maxLength={140} error={err(e, 'value.announcement.text')} {...register('value.announcement.text')} />
            <div className={s.grid2}>
              <Input label="Link text" optional placeholder="Book a fitting" error={err(e, 'value.announcement.ctaLabel')} {...register('value.announcement.ctaLabel')} />
              <Input label="Link to" optional placeholder="/book" hint="A page on the site, or a full link" error={err(e, 'value.announcement.ctaTo')} {...register('value.announcement.ctaTo')} />
            </div>
          </>
        )}
        <p className={s.footnote}>People who closed the bar see it again when the message changes.</p>
      </fieldset>

      {[0, 1].map((i) => (
        <fieldset key={i} className={s.fieldset}>
          <legend>{i === 0 ? 'Hero, left panel (tailoring)' : 'Hero, right panel (try-on)'}</legend>
          <div className={s.grid2}>
            <Input label="Small heading" maxLength={40} error={err(e, `value.hero.${i}.eyebrow`)} {...register(`value.hero.${i}.eyebrow`)} />
            <Input label="Headline" maxLength={70} error={err(e, `value.hero.${i}.title`)} {...register(`value.hero.${i}.title`)} />
          </div>
          <Textarea label="Line underneath" rows={2} maxLength={200} error={err(e, `value.hero.${i}.text`)} {...register(`value.hero.${i}.text`)} />
          <div className={s.grid2}>
            <Input label="Button text" maxLength={30} error={err(e, `value.hero.${i}.ctaLabel`)} {...register(`value.hero.${i}.ctaLabel`)} />
            <Input label="Button goes to" error={err(e, `value.hero.${i}.ctaTo`)} {...register(`value.hero.${i}.ctaTo`)} />
          </div>
        </fieldset>
      ))}

      <fieldset className={s.fieldset}>
        <legend>Sections on the home page</legend>
        <p className={s.footnote}>The hero and “Visit us” always show. Switch off anything that’s out of season, like the weddings feature.</p>
        <div className={s.sectionToggles}>
          {HOME_SECTIONS.values.map((k) => (
            <Checkbox key={k} label={HOME_SECTION_LABELS[k]} {...register(`value.sections.${k}`)} />
          ))}
        </div>
      </fieldset>
    </>
  );
}

function HomeContent() {
  const { data, isLoading, isError, refetch } = useSettings();
  if (isLoading) return <Skeleton height={520} radius={12} />;
  if (isError) return <EmptyState title="We couldn’t load the home page settings" action={<Button onClick={() => refetch()}>Try again</Button>} />;
  return (
    <div className={s.stack}>
      <SettingCard settingKey="home" value={data.home} title="Home page" description="The wording on the home page. The photos are in the next card." savedMessage="Saved: the home page is updated">
        {() => <HomeFields />}
      </SettingCard>
      <HomePhotos value={data['home.photos']} />
    </div>
  );
}

export default function ContentAdminPage() {
  const [params, setParams] = useSearchParams();
  const tabs = ['home', 'journal', 'testimonials', 'faq', 'messages'];
  const tab = tabs.includes(params.get('tab')) ? params.get('tab') : 'home';
  // The unread count for the Messages tab.
  const unread = useQuery({ queryKey: qk.adminMessages({ status: 'new', limit: 1 }), queryFn: () => adminSiteApi.messages({ status: 'new', limit: 1 }), refetchInterval: 60_000 });
  const lazyPanel = (node) => <Suspense fallback={<Skeleton height={420} radius={12} />}>{node}</Suspense>;

  return (
    <div className={a.page}>
      <Seo title="Content" noindex />
      <header className={a.head}>
        <div>
          <p className={a.eyebrow}>Content</p>
          <h1 className={a.title}>What the site says</h1>
          <p className={a.muted}>The home page, the journal, what customers say about you, and questions people ask.</p>
        </div>
        <Button href="/" target="_blank" rel="noreferrer" variant="secondary" iconRight={<ExternalLink size={15} />}>
          View the site
        </Button>
      </header>

      <Tabs
        items={[
          { id: 'home', label: 'Home page', content: <HomeContent /> },
          { id: 'journal', label: 'Journal', content: lazyPanel(<JournalAdmin />) },
          { id: 'testimonials', label: 'Testimonials', content: lazyPanel(<OrderedContent kind="testimonials" />) },
          { id: 'faq', label: 'FAQ', content: lazyPanel(<OrderedContent kind="faqs" />) },
          { id: 'messages', label: 'Messages', count: unread.data?.meta?.unread || undefined, content: lazyPanel(<MessagesInbox />) },
        ]}
        value={tab}
        onChange={(id) => setParams({ tab: id }, { replace: true })}
        className={s.tabs}
        panelClassName={s.panel}
      />
    </div>
  );
}
