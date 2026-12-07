import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Archive, Inbox, Mail, MessageCircle, Phone, RotateCcw } from 'lucide-react';
import { CONTACT_TOPIC_LABELS } from '@northwear/shared/constants';
import { adminSiteApi, qk } from '@/lib/endpoints';
import { Badge, Button, EmptyState, Skeleton } from '@/components/ui';
import s from './site.module.scss';

const when = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });
const FILTERS = [
  ['new', 'New'],
  ['replied', 'Replied'],
  ['archived', 'Archived'],
];

/** Messages from the contact page. Reply from your own email; the status keeps the team in step. */
export default function MessagesInbox() {
  const [params] = useSearchParams();
  const focus = params.get('message');
  const [status, setStatus] = useState('new');
  const qc = useQueryClient();
  const query = { status, limit: 50 };
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminMessages(query), queryFn: () => adminSiteApi.messages(query), placeholderData: keepPreviousData });

  useEffect(() => {
    if (!focus || !data) return;
    document.getElementById(`message-${focus}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focus, data]);

  const update = useMutation({
    mutationFn: ({ id, status: next }) => adminSiteApi.updateMessage(id, next),
    onSuccess: (m) => {
      qc.invalidateQueries({ queryKey: ['admin', 'site', 'messages'] });
      qc.invalidateQueries({ queryKey: qk.deskNotifications });
      toast.success(m.status === 'replied' ? 'Marked as replied' : m.status === 'archived' ? 'Archived' : 'Moved back to new');
    },
    onError: (e) => toast.error(e.message),
  });

  const list = data?.data || [];
  return (
    <div className={s.stack}>
      <div className={s.listHead}>
        <div className={s.chips} role="group" aria-label="Show messages">
          {FILTERS.map(([v, l]) => (
            <button key={v} type="button" className={s.chip} aria-pressed={status === v} onClick={() => setStatus(v)}>
              {l}
              {v === 'new' && data?.meta?.unread ? ` (${data.meta.unread})` : ''}
            </button>
          ))}
        </div>
      </div>
      {isLoading && <Skeleton height={200} radius={12} />}
      {isError && <EmptyState title="We couldn’t load the messages" action={<Button onClick={() => refetch()}>Try again</Button>} />}
      {data && !list.length && <EmptyState icon={<Inbox />} title={status === 'new' ? 'All caught up' : 'Nothing here'} description={status === 'new' ? 'New messages from the contact page land here, and in the bell.' : undefined} />}
      {list.length > 0 && (
        <ul className={s.messages}>
          {list.map((m) => {
            const subject = encodeURIComponent(`Re: your message to North Wear`);
            const quoted = encodeURIComponent(`\n\n\n— On ${when.format(new Date(m.createdAt))} you wrote:\n> ${m.message.replace(/\n/g, '\n> ')}`);
            return (
              <li key={m.id} id={`message-${m.id}`} className={s.message} data-focus={focus === m.id || undefined}>
                <div className={s.messageHead}>
                  <div>
                    <p className={s.rowTitle}>{m.name}</p>
                    <p className={s.rowMeta}>
                      <Badge tone="outline">{CONTACT_TOPIC_LABELS[m.topic] || 'Other'}</Badge>
                      <span>{when.format(new Date(m.createdAt))}</span>
                      {m.handledBy && (
                        <span>
                          {m.status === 'archived' ? 'Archived' : 'Replied'} by {m.handledBy}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <p className={s.messageText}>{m.message}</p>
                <div className={s.messageActions}>
                  <Button size="sm" href={`mailto:${m.email}?subject=${subject}&body=${quoted}`} iconLeft={<Mail size={15} />} onClick={() => m.status === 'new' && update.mutate({ id: m.id, status: 'replied' })}>
                    Reply by email
                  </Button>
                  {m.phone && (
                    <>
                      <Button size="sm" variant="secondary" href={`https://wa.me/${m.phone.replace(/^0/, '234').replace(/\D/g, '')}`} target="_blank" rel="noreferrer" iconLeft={<MessageCircle size={15} />}>
                        WhatsApp
                      </Button>
                      <Button size="sm" variant="ghost" href={`tel:${m.phone}`} iconLeft={<Phone size={15} />}>
                        {m.phone}
                      </Button>
                    </>
                  )}
                  <span className={s.spacer} />
                  {m.status === 'new' && (
                    <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: m.id, status: 'replied' })}>
                      Mark replied
                    </Button>
                  )}
                  {m.status !== 'archived' ? (
                    <Button size="sm" variant="ghost" iconLeft={<Archive size={15} />} onClick={() => update.mutate({ id: m.id, status: 'archived' })}>
                      Archive
                    </Button>
                  ) : (
                    <Button size="sm" variant="ghost" iconLeft={<RotateCcw size={15} />} onClick={() => update.mutate({ id: m.id, status: 'new' })}>
                      Move to new
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
