import { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { whatsappLink } from '@/config/site';
import s from './WhatsAppButton.module.scss';

/**
 * Most of our clients would rather WhatsApp than fill in a form.
 * On phones the bubble waits until you've scrolled past the first screen (so it never sits on a
 * headline or the first thing you'd tap) and steps aside at the footer, which has its own link.
 */
export function WhatsAppButton() {
  const [scrolled, setScrolled] = useState(false);
  const [atFooter, setAtFooter] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight * 0.6);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    const footer = document.querySelector('footer');
    const io = footer && 'IntersectionObserver' in window ? new IntersectionObserver(([e]) => setAtFooter(e.isIntersecting), { rootMargin: '0px 0px -40px 0px' }) : null;
    if (io) io.observe(footer);
    return () => {
      window.removeEventListener('scroll', onScroll);
      io?.disconnect();
    };
  }, []);

  return (
    <a
      href={whatsappLink()}
      className={s.btn}
      data-scrolled={scrolled || undefined}
      data-at-footer={atFooter || undefined}
      target="_blank"
      rel="noreferrer"
      aria-label="Chat with North Wear on WhatsApp"
    >
      <MessageCircle size={22} aria-hidden="true" />
      <span className={s.label}>Chat with us</span>
    </a>
  );
}
