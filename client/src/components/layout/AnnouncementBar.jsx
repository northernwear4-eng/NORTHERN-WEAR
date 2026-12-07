import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useSite } from '@/hooks/useSite';
import { SmartLink } from './SmartLink';
import s from './AnnouncementBar.module.scss';

const STORE = 'nw-announce-dismissed';

const readDismissed = () => {
  try {
    return sessionStorage.getItem(STORE);
  } catch {
    return null;
  }
};

/**
 * The bar across the top of the site. Its wording is set in Admin → Content → Home page.
 * Closing it hides that message for the rest of the visit. The head script in
 * index.html hides a closed bar before the first paint (`data-announce`), so even a
 * prerendered page never flashes it; this component then catches up once it's live.
 */
export function AnnouncementBar() {
  const { announcement } = useSite();
  const key = announcement ? `nw-announce-${announcement.id}` : null;
  const [dismissed, setDismissed] = useState(null);
  useEffect(() => setDismissed(readDismissed()), []);
  if (!announcement || dismissed === key) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(STORE, key);
    } catch {
      /* private mode */
    }
    setDismissed(key);
  };

  return (
    <div className={s.bar} role="region" aria-label="Announcement" data-announce={key}>
      <p className={s.text}>
        {announcement.text}{' '}
        {announcement.cta && (
          <SmartLink to={announcement.cta.to} className={s.link}>
            {announcement.cta.label}
          </SmartLink>
        )}
      </p>
      <button type="button" className={s.close} onClick={dismiss} aria-label="Dismiss announcement">
        <X size={14} />
      </button>
    </div>
  );
}
