import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { RotateCw } from 'lucide-react';
import s from './misc.module.scss';

/** Last-resort error screen. Plain HTML buttons: it must work even if the app shell broke. */
export function RouteError() {
  const error = useRouteError();
  const isChunk = /Failed to fetch dynamically imported module|Importing a module script failed/i.test(error?.message || '');
  const is404 = isRouteErrorResponse(error) && error.status === 404;

  return (
    <section className={s.page} role="alert">
      <p className={s.eyebrow}>{is404 ? 'Not found' : 'Something went wrong'}</p>
      <h1 className={s.title}>{isChunk ? 'A newer version is ready' : is404 ? "We couldn't find that page" : 'A stitch came loose'}</h1>
      <p className={s.text}>
        {isChunk
          ? 'We updated North Wear while you were browsing. Reload to get the latest version.'
          : 'Sorry about that. Reloading usually fixes it. If it keeps happening, message us on WhatsApp and we’ll sort it out.'}
      </p>
      <div className={s.actions}>
        <button type="button" onClick={() => window.location.reload()} style={{ display: 'inline-flex', gap: 8, alignItems: 'center', padding: '12px 24px', borderRadius: 6, border: 0, background: 'var(--color-accent)', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>
          <RotateCw size={16} /> Reload
        </button>
        <a href="/" style={{ padding: '12px 24px' }}>
          Go home
        </a>
      </div>
    </section>
  );
}
