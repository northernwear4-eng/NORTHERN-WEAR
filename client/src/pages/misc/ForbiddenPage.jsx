import { Button } from '@/components/ui/Button';
import { Seo } from '@/components/layout/Seo';
import s from './misc.module.scss';

export default function ForbiddenPage() {
  return (
    <section className={s.page}>
      <Seo title="No access" noindex />
      <p className={s.eyebrow}>Staff only</p>
      <h1 className={s.title}>This room is for the team</h1>
      <p className={s.text}>Your account doesn't have access to this area. If you think it should, ask an administrator to update your role.</p>
      <div className={s.actions}>
        <Button to="/account">Go to my account</Button>
        <Button to="/" variant="secondary">
          Back to the site
        </Button>
      </div>
    </section>
  );
}
