import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ArrowUp, Check, Facebook, Instagram, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { footerNav, whatsappLink } from '@/config/site';
import { useSite } from '@/hooks/useSite';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { newsletterApi } from '@/lib/endpoints';
import { Logo } from '@/components/brand/Logo';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PrefetchLink } from './PrefetchLink';
import s from './SiteFooter.module.scss';

// One field: a plain check keeps the form library off every page. The server validates too.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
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
      <h2 id="newsletter-title" className={s.newsTitle}>
        Letters from the workshop
      </h2>
      <p className={s.newsText}>New fabrics as they land, academy intakes and the occasional Sallah reminder. Once or twice a month, never more.</p>
      {done ? (
        <p className={s.thanks} role="status">
          <Check size={18} aria-hidden="true" /> Na gode! You’re on the list.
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
          <Button type="submit" variant="gold" loading={mutation.isPending}>
            Sign up
          </Button>
        </form>
      )}
    </section>
  );
}

/**
 * One deep-green band: the brand and the newsletter, then where to find us, the
 * site's sections and how to reach us, then the small print. On phones the link
 * columns pair up two by two so the footer stays short.
 */
export function SiteFooter() {
  const site = useSite();
  const reduced = usePrefersReducedMotion();
  const address = site.addressLine || site.address.join(', ');
  const toTop = () => window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });

  return (
    <footer className={s.footer}>
      <div className={s.top}>
        <div className={s.brand}>
          <Logo />
          <p className={s.blurb}>
            A tailoring house in {site.city}. We cut every garment to one person’s measurements, and we teach the craft to the next generation.
          </p>
          <div className={s.social}>
            <a href={site.social.instagram} target="_blank" rel="noreferrer" aria-label="North Wear on Instagram">
              <Instagram size={18} aria-hidden="true" />
            </a>
            <a href={site.social.facebook} target="_blank" rel="noreferrer" aria-label="North Wear on Facebook">
              <Facebook size={18} aria-hidden="true" />
            </a>
            <a href={whatsappLink()} target="_blank" rel="noreferrer" aria-label="Chat with us on WhatsApp">
              <MessageCircle size={18} aria-hidden="true" />
            </a>
          </div>
        </div>
        <Newsletter />
      </div>

      <div className={s.cols}>
        <div className={s.visit}>
          <h2 className={s.colTitle}>Visit the workshop</h2>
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
          <a className={s.directions} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.mapQuery || address)}`} target="_blank" rel="noreferrer">
            <MapPin size={14} aria-hidden="true" /> Get directions
          </a>
        </div>

        {Object.entries(footerNav).map(([title, links]) => (
          <nav key={title} className={s.col} aria-label={title}>
            <h2 className={s.colTitle}>{title}</h2>
            <ul>
              {links.map((l) => (
                <li key={l.to}>
                  <PrefetchLink to={l.to}>{l.label}</PrefetchLink>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        <div className={s.col}>
          <h2 className={s.colTitle}>Talk to us</h2>
          <ul className={s.contact}>
            {site.phone && (
              <li>
                <a href={`tel:${site.phone.replace(/\s/g, '')}`}>
                  <Phone size={14} aria-hidden="true" /> {site.phone}
                </a>
              </li>
            )}
            <li>
              <a href={whatsappLink()} target="_blank" rel="noreferrer">
                <MessageCircle size={14} aria-hidden="true" /> WhatsApp
              </a>
            </li>
            <li>
              <a href={`mailto:${site.email}`}>
                <Mail size={14} aria-hidden="true" /> {site.email}
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className={s.bottom}>
        <div className={s.bottomInner}>
          {/* The year is the visitor's, not the build's: let React correct it quietly. */}
          <span suppressHydrationWarning>
            © {new Date().getFullYear()} {site.name}. Cut and sewn in Northern Nigeria.
          </span>
          <span className={s.legal}>
            <PrefetchLink to="/privacy">Privacy</PrefetchLink>
            <PrefetchLink to="/terms">Terms of sale</PrefetchLink>
            <button type="button" className={s.toTop} onClick={toTop}>
              Back to top <ArrowUp size={14} aria-hidden="true" />
            </button>
          </span>
        </div>
      </div>
    </footer>
  );
}
