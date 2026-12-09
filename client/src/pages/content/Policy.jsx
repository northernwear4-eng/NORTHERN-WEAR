/**
 * The shared layout for the privacy notice and the terms: a short summary up
 * top, then numbered sections with an in-page index on wide screens.
 */
import { Seo } from '@/components/layout/Seo';
import { useSite } from '@/hooks/useSite';
import s from './content.module.scss';

export function Policy({ title, description, updated, summary, sections }) {
  const site = useSite();
  return (
    <div className={s.page}>
      <Seo title={title} description={description} />
      <header className={s.head}>
        <p className={s.eyebrow}>Last updated {updated}</p>
        <h1 className={s.title}>{title}</h1>
        <p className={s.lead}>{summary}</p>
      </header>
      <div className={s.policy}>
        <nav className={s.policyIndex} aria-label="On this page">
          <ol>
            {sections.map((sec) => (
              <li key={sec.id}>
                <a href={`#${sec.id}`}>{sec.title}</a>
              </li>
            ))}
          </ol>
        </nav>
        <div className={s.policyBody}>
          {sections.map((sec, i) => (
            <section key={sec.id} id={sec.id} aria-labelledby={`${sec.id}-h`}>
              <h2 id={`${sec.id}-h`}>
                <span aria-hidden="true">{String(i + 1).padStart(2, '0')}</span> {sec.title}
              </h2>
              {sec.body}
            </section>
          ))}
          <p className={s.policyContact}>
            Questions about any of this? Write to <a href={`mailto:${site.email}`}>{site.email}</a> or call {site.phone}.
          </p>
        </div>
      </div>
    </div>
  );
}
