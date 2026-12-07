import { PackageCheck, Ruler, Scissors, Shirt, Sparkles } from 'lucide-react';
import { Reveal } from './Reveal';
import s from './Home.module.scss';

const steps = [
  { icon: Shirt, title: 'Choose', text: 'Pick a style and a fabric online, or browse the shelves with us at the workshop.' },
  { icon: Sparkles, title: 'Try it on', text: 'Upload one photo and see the look on you. Swap fabrics until it feels right.' },
  { icon: Ruler, title: 'Measure', text: 'Use our guided measuring with short videos, or book a visit and we’ll take them.' },
  { icon: Scissors, title: 'We tailor', text: 'Cut by hand, sewn by one tailor from start to finish. Track every stage live.' },
  { icon: PackageCheck, title: 'Delivered', text: 'Collect from the workshop or have it delivered anywhere in Nigeria.' },
];

export function HowItWorks() {
  return (
    <section className={s.process} aria-labelledby="process-title">
      <Reveal className={s.sectionHead}>
        <h2 id="process-title" className={s.caps}>
          How it works
        </h2>
        <p className={s.subcaps}>From first idea to the day you wear it</p>
      </Reveal>
      <ol className={s.steps}>
        {steps.map(({ icon: Icon, title, text }, i) => (
          <Reveal as="li" key={title} delay={i * 0.06} className={s.step}>
            <span className={s.stepNum}>{i + 1}</span>
            <span className={s.stepIcon} aria-hidden="true">
              <Icon strokeWidth={1.4} />
            </span>
            <h3 className={s.stepTitle}>{title}</h3>
            <p className={s.stepText}>{text}</p>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}
