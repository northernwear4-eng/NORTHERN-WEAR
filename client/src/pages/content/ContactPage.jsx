import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, Mail, MessageCircle, Phone, Send } from 'lucide-react';
import { contactInput } from '@northwear/shared/schemas';
import { CONTACT_TOPICS, CONTACT_TOPIC_LABELS } from '@northwear/shared/constants';
import { contentApi } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { openLabel } from '@/lib/hours';
import { whatsappLink } from '@/config/site';
import { useSite } from '@/hooks/useSite';
import { useAuth } from '@/hooks/useAuth';
import { useHydrated } from '@/hooks/useHydrated';
import { Seo } from '@/components/layout/Seo';
import { Button, Input, Select, Textarea } from '@/components/ui';
import s from './content.module.scss';

const TOPICS = CONTACT_TOPICS.values.map((v) => ({ value: v, label: CONTACT_TOPIC_LABELS[v] }));


function ContactForm({ onSent }) {
  const { user } = useAuth();
  // The topic can be preset from a link: /contact?topic=academy
  const [params] = useSearchParams();
  const preset = CONTACT_TOPICS.values.includes(params.get('topic')) ? params.get('topic') : '';
  const form = useForm({
    resolver: zodResolver(contactInput),
    mode: 'onTouched',
    defaultValues: { name: user?.name || '', email: user?.email || '', phone: user?.phone || '', topic: preset, message: '', website: '' },
  });
  const { register, handleSubmit, formState, setError } = form;
  const e = formState.errors;

  const send = useMutation({
    mutationFn: contentApi.contact,
    onSuccess: (_d, values) => onSent(values),
    onError: (err) => {
      if (!applyServerErrors(err, setError)) toast.error('We couldn’t send that', { description: err.message || 'Check your connection and try again.' });
    },
  });

  return (
    <form className={s.form} onSubmit={handleSubmit((v) => send.mutate(v))} noValidate aria-labelledby="contact-form-title">
      <h2 id="contact-form-title" className="visually-hidden">
        Send us a message
      </h2>
      <div className={s.formRow}>
        <Input label="Your name" autoComplete="name" error={e.name?.message} {...register('name')} />
        <Input label="Email" type="email" autoComplete="email" error={e.email?.message} {...register('email')} />
      </div>
      <div className={s.formRow}>
        <Input label="Phone" optional type="tel" autoComplete="tel" inputMode="tel" hint="If you’d like a call back" error={e.phone?.message} {...register('phone')} />
        <Select label="What’s it about?" placeholder="Choose one" options={TOPICS} error={e.topic?.message} {...register('topic')} />
      </div>
      <Textarea label="Your message" rows={6} maxLength={4000} error={e.message?.message} {...register('message')} />
      {/* Left empty by people; bots fill it in. */}
      <div className={s.trap} aria-hidden="true">
        <label>
          Leave this empty
          <input type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
        </label>
      </div>
      <div className={s.formFoot}>
        <span>We usually reply within a working day.</span>
        <Button type="submit" loading={send.isPending} iconRight={<Send size={16} />}>
          Send message
        </Button>
      </div>
    </form>
  );
}

export default function ContactPage() {
  const site = useSite();
  const [sent, setSent] = useState(null);
  // Open or closed depends on the visitor's clock, not the moment the page was built: until
  // the page is live the badge keeps its place but stays blank.
  const hydrated = useHydrated();
  const status = openLabel(site.rawHours);
  const isOpen = hydrated && status?.startsWith('Open');

  return (
    <div className={s.page}>
      <Seo title="Contact" description={`Visit the workshop in ${site.city}, call, WhatsApp or write to us.`} />

      <header className={s.head}>
        <p className={s.eyebrow}>Contact</p>
        <h1 className={s.title}>Come by, or write to us</h1>
        <p className={s.lead}>Questions about a garment, a fitting, the Academy or anything else. A person at the workshop reads every message.</p>
      </header>

      <div className={s.contactGrid}>
        <div aria-live="polite">
          {sent ? (
            <div className={s.sent}>
              <span className={s.sentIcon} aria-hidden="true">
                <Check size={22} />
              </span>
              <h2>Thank you, {sent.name.split(' ')[0]}</h2>
              <p>
                Your message is with the workshop. We’ve sent a copy to <strong>{sent.email}</strong> and will reply there, usually within a working day.
              </p>
              <Button variant="secondary" onClick={() => setSent(null)}>
                Send another message
              </Button>
            </div>
          ) : (
            <ContactForm onSent={setSent} />
          )}
        </div>

        <aside className={s.visit} aria-label="Visit the workshop">
          <div className={s.visitCard}>
            <h2>The workshop</h2>
            {status && (
              <span className={s.openBadge} data-open={isOpen || undefined} style={hydrated ? undefined : { visibility: 'hidden' }}>
                {hydrated ? status : 'Opening hours'}
              </span>
            )}
            <address>
              {site.address.map((l) => (
                <span key={l}>
                  {l}
                  <br />
                </span>
              ))}
            </address>
            <dl className={s.hours}>
              {site.hours.map(([d, h]) => (
                <div key={d}>
                  <dt>{d}</dt>
                  <dd>{h}</dd>
                </div>
              ))}
            </dl>
            <ul className={s.channels}>
              <li>
                <a href={whatsappLink()} target="_blank" rel="noreferrer">
                  <MessageCircle size={18} aria-hidden="true" /> WhatsApp us
                </a>
              </li>
              <li>
                <a href={`tel:${site.phone.replace(/\s/g, '')}`}>
                  <Phone size={18} aria-hidden="true" /> {site.phone}
                </a>
              </li>
              <li>
                <a href={`mailto:${site.email}`}>
                  <Mail size={18} aria-hidden="true" /> {site.email}
                </a>
              </li>
            </ul>
          </div>
          <div className={s.map}>
            <iframe
              title={`Map showing North Wear in ${site.city}`}
              src={`https://www.google.com/maps?q=${encodeURIComponent(site.mapQuery)}&output=embed`}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
