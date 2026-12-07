import { Seo } from '@/components/layout/Seo';
import { imageUrl } from '@/lib/media';
import { localBusinessLd } from '@/lib/seo';
import { useSite } from '@/hooks/useSite';
import { useHomePhotos } from '@/hooks/useHomePhotos';
import { Hero } from '@/components/home/Hero';
import { Intro } from '@/components/home/Intro';
import { Services } from '@/components/home/Services';
import { CategoryMosaic } from '@/components/home/CategoryMosaic';
import { HowItWorks } from '@/components/home/HowItWorks';
import { TryOnBand } from '@/components/home/TryOnBand';
import { WeddingFeature } from '@/components/home/WeddingFeature';
import { Testimonials } from '@/components/home/Testimonials';
import { AcademyBand } from '@/components/home/AcademyBand';
import { CareersBand } from '@/components/home/CareersBand';
import { VisitUs } from '@/components/home/VisitUs';
import { Gallery } from '@/components/home/Gallery';

/** In page order. The hero and "Visit us" always show; the rest can be switched off in Admin → Content. */
const SECTIONS = [
  ['intro', Intro],
  ['services', Services],
  ['categories', CategoryMosaic],
  ['howItWorks', HowItWorks],
  ['tryOn', TryOnBand],
  ['wedding', WeddingFeature],
  ['testimonials', Testimonials],
  ['academy', AcademyBand],
  ['careers', CareersBand],
];

export default function HomePage() {
  const site = useSite();
  const photo = useHomePhotos();
  const on = (key) => site.home?.sections?.[key] !== false;
  return (
    <>
      <Seo
        description="Bespoke kaftans, babban riga, senators, suits and bridal, cut to your measurements in Kano. Try any style on yourself with one photo."
        image={imageUrl(photo('heroLeft').src, { w: 1200, h: 630 })}
        jsonLd={localBusinessLd(site)}
      />
      <Hero />
      {SECTIONS.filter(([key]) => on(key)).map(([key, Section]) => (
        <Section key={key} />
      ))}
      <VisitUs />
      {on('gallery') && <Gallery />}
    </>
  );
}
