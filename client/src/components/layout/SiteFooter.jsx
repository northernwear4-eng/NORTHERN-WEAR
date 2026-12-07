import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check, Instagram, Facebook, MessageCircle } from 'lucide-react';
import { footerNav, whatsappLink } from '@/config/site';
import { useSite } from '@/hooks/useSite';
import { newsletterApi } from '@/lib/endpoints';
import { Logo } from '@/components/brand/Logo';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PrefetchLink } from './PrefetchLink';
import s from './SiteFooter.module.scss';

// One field: a plain check keeps the form library off every page. The server validates too.
const EMAIL = /^[^s@]+@[^s@]+.[^s@]{2,}$/;
const checkEmail = (v) => (EMAIL.test(v.trim()) ? null : 'Enter a valid email address');

function Newsletter() {
  const [done, setDone] = useState(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const mutation = useMutation({
    mutationFn: (value) => newsletterApi.subscribe(value, 'footer'),
    onSuccess: () => setDone(true),
    onError: (err) => setError(err.message),
  });
  const submit = (e) => {
    e.preventDefault();
    const problem = checkEmail(email);
    setError(problem);
    if (!problem) mutation.mutate(email.trim());
  };

  return (
    <section className={s.newsletter} aria-labelledby="newsletter-title">
      <div className={s.newsInner}>
        <div>
          <h2 id="newsletter-title" className={s.newsTitle}>
            Letters from the workshop
          </h2>
          <p className={s.newsText}>New fabrics as they land, academy intakes, and the occasional Sallah reminder. Once or twice a month, never more.</p>
        </div>
        {done ? (
          <p className={s.thanks} role="status">
            <Check size={18} aria-hidden="true" /> Na gode! You're on the list.
          </p>
        ) : (
          <form className={s.newsForm} onSubmit={submit} noValidate>
            <Input
              type="email"
              autoComplete="email"
              placeholder="Your email address"
              aria-label="Email address"
              name="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              onBlur={() => email && setError(checkEmail(email))}
              error={error}
            />
            <Button type="submit" loading={mutation.isPending}>
              Sign up
            </Button>
          </form>
        )}
      </div>
    </section>
  );
}

export function SiteFooter() {
  const site = useSite();
  return (
    <footer className={s.footer}>
      <Newsletter />
      <div className={s.main}>
        <div className={s.inner}>
          <div className={s.brand}>
            <Logo />
            <p className={s.blurb}>
              A tailoring house in {site.city}. We cut every garment to one person's measurements, and we teach the craft to the next generation.
            </p>
            <div className={s.social}>
              <a href={site.social.instagram} target="_blank" rel="noreferrer" aria-label="Instagram">
                <Instagram size={18} />
              </a>
              <a href={site.social.facebook} target="_blank" rel="noreferrer" aria-label="Facebook">
                <Facebook size={18} />
              </a>
              <a href={whatsappLink()} target="_blank" rel="noreferrer" aria-label="WhatsApp">
                <MessageCircle size={18} />
              </a>
            </div>
          </div>

          <div className={`${s.col} ${s.visitCol}`}>
            <h3 className={s.colTitle}>Visit</h3>
            <address className={s.address}>
              {site.address.map((line) => (
                <span key={line}>{line}</span>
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
          </div>

          {Object.entries(footerNav).map(([title, links]) => (
            <nav key={title} className={s.col} aria-label={title}>
              <h3 className={s.colTitle}>{title}</h3>
              <ul>
                {links.map((l) => (
                  <li key={l.to}>
                    <PrefetchLink to={l.to}>{l.label}</PrefetchLink>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className={s.bottom}>
          {/* The year is the visitor's, not the build's: let React correct it quietly. */}
          <span suppressHydrationWarning>
            © {new Date().getFullYear()} {site.name}. Cut and sewn in Northern Nigeria.
          </span>
          <span className={s.legal}>
            <PrefetchLink to="/faq">Privacy</PrefetchLink>
            <PrefetchLink to="/faq">Terms</PrefetchLink>
            <a href={`mailto:${site.email}`}>{site.email}</a>
          </span>
        </div>
      </div>
    </footer>
  );
}
