import { Button } from '@/components/ui/Button';
import { Reveal } from './Reveal';
import s from './Home.module.scss';

export function CareersBand() {
  return (
    <section className={s.careers} aria-labelledby="careers-title">
      <Reveal className={s.careersInner}>
        <div>
          <p className={s.eyebrowGold}>Careers</p>
          <h2 id="careers-title" className={s.careersTitle}>
            We're looking for good hands.
          </h2>
        </div>
        <p className={s.careersText}>
          Master tailors, embroiderers, stylists and a paid apprenticeship for 2027. Academy graduates get a fast track to an interview.
        </p>
        <div className={s.careersActions}>
          <Button to="/careers">See open roles</Button>
          <Button to="/careers/apprenticeship" variant="ghost">
            Apprenticeships
          </Button>
        </div>
      </Reveal>
    </section>
  );
}
