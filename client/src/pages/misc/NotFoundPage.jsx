import { Button } from '@/components/ui/Button';
import { Seo } from '@/components/layout/Seo';
import s from './misc.module.scss';

export default function NotFoundPage() {
  return (
    <section className={s.page}>
      <Seo title="Page not found" noindex />
      <p className={s.code}>404</p>
      <h1 className={s.title}>This one slipped off the rail</h1>
      <p className={s.text}>The page you were looking for has moved or never existed. Let's get you back to something that fits.</p>
      <div className={s.actions}>
        <Button to="/">Go home</Button>
        <Button to="/collections" variant="secondary">
          Browse styles
        </Button>
      </div>
    </section>
  );
}
