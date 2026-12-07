import { ArrowRight } from 'lucide-react';
import { photos } from '@/config/photos';
import { Seo } from '@/components/layout/Seo';
import { Button, Img } from '@/components/ui';
import { useSite } from '@/hooks/useSite';
import s from './content.module.scss';

const VALUES = [
  {
    title: 'Fit before fashion',
    text: 'Every garment is drafted from one person’s measurements. We would rather add a fitting than send out something that almost fits.',
  },
  {
    title: 'Finished by hand',
    text: 'Buttonholes, hems and embroidery are done by hand at the bench. It takes longer, and it is why our robes still look right years later.',
  },
  {
    title: 'Teach what we know',
    text: 'The Academy and our apprenticeships pass the craft on, so the next generation of Kano tailors learns it properly.',
  },
];

export default function AboutPage() {
  const site = useSite();
  return (
    <div className={s.page}>
      <Seo title="Our story" description="A tailoring house in Kano, built on fittings, hand finishing and the people who taught us." image={photos.workshop} />

      <section className={s.aboutHero}>
        <div>
          <p className={s.eyebrow}>Our story</p>
          <h1 className={s.title}>A tailoring house in {site.city}</h1>
          <p className={s.lead}>
            North Wear started at one cutting table and one sewing machine, making kaftans for neighbours. It is still the same idea: clothes cut for one person,
            fitted properly, and finished by hand.
          </p>
        </div>
        <div className={s.aboutArt}>
          <Img src={photos.workshop} alt="A tailor sewing at his station in the workshop" ratio={4 / 3} sizes="(min-width: 1024px) 50vw, 100vw" priority />
        </div>
      </section>

      <section className={s.story} aria-labelledby="story-title">
        <div className={s.storyAside}>
          <h2 id="story-title" className={s.sectionTitle}>
            How we work
          </h2>
          <p className={s.muted}>From the first measurement to the final press, the same small team looks after your garment.</p>
        </div>
        <div className={s.storyBody}>
          <p>
            Most of our clients find us the way people always have in the North: someone at a wedding asks who made their babban riga. We take that seriously.
            A garment that leaves the workshop is a conversation about us that we are not there for.
          </p>
          <p>
            So we measure carefully, and we keep your measurements on file. We cut from patterns drafted for you, not adjusted from a standard size. We fit,
            and fit again when it matters. A wedding robe gets three fittings; a kaftan for Friday usually needs one.
          </p>
          <blockquote className={s.pullQuote}>“A machine buttonhole is a hole with thread around it. A hand buttonhole is a small piece of embroidery.”</blockquote>
          <p>
            We added the AI try-on because people kept asking the same question at the counter: what would this fabric look like on me? Now you can see it at
            home, with one photo, before anything is cut. The fit still comes from your measurements and your fittings with us.
          </p>
          <p>
            The Academy grew out of the apprentices we trained at the bench. Today it runs short courses for beginners and masterclasses for working tailors,
            with certificates anyone can check online.
          </p>
        </div>
      </section>

      <section className={s.section} aria-labelledby="values-title">
        <h2 id="values-title" className={s.sectionTitle}>
          What we hold to
        </h2>
        <ul className={s.values}>
          {VALUES.map((v) => (
            <li key={v.title}>
              <h3>{v.title}</h3>
              <p>{v.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.section} aria-label="In the workshop">
        <div className={s.photoPair}>
          <figure>
            <Img src={photos.cuttingTable} alt="A tailor cutting fabric on a wide table" ratio={4 / 3} sizes="(min-width: 1024px) 55vw, 58vw" />
            <figcaption>The cutting table, where every pattern is laid out by hand.</figcaption>
          </figure>
          <figure>
            <Img src={photos.academyDetail} alt="Hand embroidery under a desk lamp" ratio={3 / 4} sizes="(min-width: 1024px) 40vw, 42vw" />
            <figcaption>Hand embroidery on a chest panel.</figcaption>
          </figure>
        </div>
      </section>

      <section className={s.band} aria-labelledby="visit-title">
        <div className={s.bandInner}>
          <div>
            <h2 id="visit-title">Come and see the workshop</h2>
            <p>Book a fitting or a consultation, or simply drop in during opening hours. There is always tea.</p>
          </div>
          <div className={s.bandActions}>
            <Button to="/book" variant="gold" iconRight={<ArrowRight size={16} />}>
              Book a fitting
            </Button>
            <Button to="/contact" variant="light">
              Find us
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
