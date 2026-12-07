import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Reveal } from './Reveal';
import s from './Home.module.scss';

export function Intro() {
  return (
    <section className={s.intro}>
      <Reveal className={s.introInner}>
        <h2 className={s.caps}>The North Wear way</h2>
        <p className={s.subcaps}>A tailoring house · Kano, Northern Nigeria</p>
        <div className={s.introText}>
          <p>
            Most of our clients find us the same way: someone at a wedding or a Friday prayer asks who made their kaftan. We take that as the
            highest compliment there is. Every garment that leaves our workshop is drafted from one person's measurements, cut by hand, and
            checked at a fitting before it is finished.
          </p>
          <p>
            We make <PrefetchLink to="/collections">kaftans and babban riga</PrefetchLink>, senators, suits, abayas and bridal pieces, and we
            keep a library of <PrefetchLink to="/fabrics">voile, shadda, brocade and atiku</PrefetchLink> on the shelves. Not sure what suits
            you? <PrefetchLink to="/try-on">Try it on with one photo</PrefetchLink>, or come in for tea and a chat. There's no charge for
            advice.
          </p>
        </div>
      </Reveal>
    </section>
  );
}
