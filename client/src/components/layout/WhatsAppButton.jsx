import { MessageCircle } from 'lucide-react';
import { whatsappLink } from '@/config/site';
import s from './WhatsAppButton.module.scss';

/** Most of our clients would rather WhatsApp than fill in a form. */
export function WhatsAppButton() {
  return (
    <a href={whatsappLink()} className={s.btn} target="_blank" rel="noreferrer" aria-label="Chat with North Wear on WhatsApp">
      <MessageCircle size={22} aria-hidden="true" />
      <span className={s.label}>Chat with us</span>
    </a>
  );
}
