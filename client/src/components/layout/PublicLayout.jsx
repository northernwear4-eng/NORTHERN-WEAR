import { Outlet, useMatches } from 'react-router-dom';
import { AnnouncementBar } from './AnnouncementBar';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { WhatsAppButton } from './WhatsAppButton';
import s from './PublicLayout.module.scss';

export function PublicLayout() {
  const matches = useMatches();
  const overlay = matches.some((m) => m.handle?.overlayHeader);
  const hideFooter = matches.some((m) => m.handle?.hideFooter);
  return (
    <div className={s.shell}>
      <AnnouncementBar />
      <SiteHeader overlay={overlay} />
      <main id="main" className={s.main} tabIndex={-1}>
        <Outlet />
      </main>
      {!hideFooter && <SiteFooter />}
      <WhatsAppButton />
    </div>
  );
}
