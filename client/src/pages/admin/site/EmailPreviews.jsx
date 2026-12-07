import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Monitor, Send, Smartphone } from 'lucide-react';
import { adminSiteApi, qk } from '@/lib/endpoints';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import s from './site.module.scss';

/**
 * Every email the site sends, with realistic sample details, exactly as it
 * arrives. "Send me a test" delivers it to your own inbox.
 */
export default function EmailPreviews() {
  const list = useQuery({ queryKey: qk.adminEmails, queryFn: adminSiteApi.emails, staleTime: 5 * 60_000 });
  const [picked, setPicked] = useState(null);
  const [width, setWidth] = useState('desktop');
  const name = picked || list.data?.[0]?.name;
  const email = useQuery({ queryKey: qk.adminEmail(name), queryFn: () => adminSiteApi.email(name), enabled: !!name, staleTime: 5 * 60_000 });
  const test = useMutation({
    mutationFn: () => adminSiteApi.testEmail(name),
    onSuccess: (r) => (r.sent ? toast.success(`Sent to ${r.to}`) : toast('Not sent: email isn’t set up yet', { description: 'Add the SMTP settings to the server’s .env. Until then emails are written to the server log.' })),
    onError: (e) => toast.error(e.message),
  });

  if (list.isLoading) return <Skeleton height={520} radius={12} />;
  if (list.isError) return <EmptyState title="We couldn’t load the emails" action={<Button onClick={() => list.refetch()}>Try again</Button>} />;

  const groups = [...new Set(list.data.map((e) => e.group))];
  const current = list.data.find((e) => e.name === name);

  return (
    <div className={s.emails}>
      <nav className={s.emailList} aria-label="Emails">
        {groups.map((g) => (
          <div key={g}>
            <p className={s.emailGroup}>{g}</p>
            <ul>
              {list.data
                .filter((e) => e.group === g)
                .map((e) => (
                  <li key={e.name}>
                    <button type="button" aria-current={e.name === name || undefined} onClick={() => setPicked(e.name)}>
                      <span>{e.label}</span>
                      <small>{e.when}</small>
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </nav>

      <section className={s.emailView} aria-label={current ? `Preview: ${current.label}` : 'Preview'}>
        <div className={s.emailBar}>
          <div className={s.emailSubject}>
            <span className={s.muted}>Subject</span>
            <strong>{email.data?.subject || current?.subject}</strong>
          </div>
          <div className={s.emailTools}>
            <div className={s.segmented} role="group" aria-label="Preview width">
              <button type="button" aria-pressed={width === 'desktop'} onClick={() => setWidth('desktop')} title="Desktop">
                <Monitor size={16} aria-hidden="true" />
                <span className="visually-hidden">Desktop</span>
              </button>
              <button type="button" aria-pressed={width === 'phone'} onClick={() => setWidth('phone')} title="Phone">
                <Smartphone size={16} aria-hidden="true" />
                <span className="visually-hidden">Phone</span>
              </button>
            </div>
            <Button size="sm" variant="secondary" iconLeft={<Send size={15} />} loading={test.isPending} onClick={() => test.mutate()}>
              Send me a test
            </Button>
          </div>
        </div>
        {name === 'applicationStage' && (
          <p className={s.emailNote}>
            The wording for each hiring stage is yours to edit in <PrefetchLink to="/admin/applicants">Applicants → Stage emails</PrefetchLink>.
          </p>
        )}
        <div className={s.emailFrame} data-width={width}>
          {email.isLoading ? (
            <Skeleton height={480} />
          ) : email.data ? (
            // Sandboxed with no scripts: the preview can't run anything or reach this page.
            <iframe title={`Email preview: ${current?.label}`} srcDoc={email.data.html} sandbox="" />
          ) : (
            <EmptyState compact title="Couldn’t load this email" action={<Button size="sm" onClick={() => email.refetch()}>Try again</Button>} />
          )}
        </div>
      </section>
    </div>
  );
}
