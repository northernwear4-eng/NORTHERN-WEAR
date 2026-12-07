import { Img } from '@/components/ui/Img';
import { Logo } from '@/components/brand/Logo';
import { photos } from '@/config/photos';
import s from './AuthShell.module.scss';

/** Split layout for the auth pages: workshop photograph on one side, the form on the other. */
export function AuthShell({ eyebrow, title, intro, children, image = photos.auth, quote }) {
  return (
    <section className={s.shell}>
      <div className={s.art}>
        <Img src={image} alt="A tailor at work at a sewing machine" fill sizes="(min-width: 1024px) 45vw, 0px" priority />
        <div className={s.artOverlay}>
          <Logo />
          <blockquote className={s.quote}>
            <p>{quote || '“A garment should fit the man, not the other way round.”'}</p>
            <footer>Said at the cutting table, most mornings</footer>
          </blockquote>
        </div>
      </div>
      <div className={s.body}>
        <div className={s.inner}>
          {eyebrow && <p className={s.eyebrow}>{eyebrow}</p>}
          <h1 className={s.title}>{title}</h1>
          {intro && <p className={s.intro}>{intro}</p>}
          <div className={s.form}>{children}</div>
        </div>
      </div>
    </section>
  );
}
