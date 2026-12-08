import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Plus, ShoppingBag, Store } from 'lucide-react';
import { PRODUCT_MAX_QTY, unitLabel } from '@northwear/shared/constants';
import { marketApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { stockText, YARDAGE_GUIDE } from '@/lib/market';
import { useAddProductToCart } from '@/hooks/useCart';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Img } from '@/components/ui/Img';
import { Skeleton } from '@/components/ui/Skeleton';
import { QtyStepper } from '@/components/commerce/CartLine';
import { ProductCard } from '@/components/market/ProductCard';
import {
  FinishChoice,
  StylePicker,
  useSewingStyles,
  withArticle,
  yardsText,
} from '@/components/market/SewingChoice';
import s from './market.module.scss';

const upperFirst = (t) => t.charAt(0).toUpperCase() + t.slice(1);

export const productQuery = (slug) => ({
  queryKey: qk.marketProduct(slug),
  queryFn: () => marketApi.product(slug),
  staleTime: 5 * 60_000,
});

/** Photos: swipe through on a phone; a main photo and thumbnails on bigger screens. */
function Gallery({ images, name }) {
  const [active, setActive] = useState(0);
  const [seen, setSeen] = useState(0);
  const strip = useRef(null);
  const photos = images.length ? images : [{ url: null, alt: '' }];
  const onScroll = () => {
    const el = strip.current;
    if (el) setSeen(Math.round(el.scrollLeft / el.clientWidth));
  };
  return (
    <div className={s.gallery}>
      <div
        className={s.swipe}
        ref={strip}
        onScroll={onScroll}
        aria-label={`Photos of ${name}`}
        role="group"
      >
        {photos.map((img, i) => (
          <div key={img.url || i} className={s.mainPhoto}>
            <Img
              src={img.url}
              alt={img.alt || (i === 0 ? name : '')}
              ratio={4 / 5}
              sizes="100vw"
              priority={i === 0}
            />
          </div>
        ))}
      </div>
      {photos.length > 1 && (
        <div className={s.dots} aria-hidden="true">
          {photos.map((img, i) => (
            <span key={img.url || i} className={clsx(i === seen && s.dotOn)} />
          ))}
        </div>
      )}
      <div className={clsx(s.mainPhoto, s.mainDesktop)}>
        <Img
          key={photos[active].url}
          src={photos[active].url}
          alt={photos[active].alt || name}
          ratio={4 / 5}
          sizes="(min-width: 768px) 55vw, 100vw"
          priority
        />
      </div>
      {photos.length > 1 && (
        <div className={s.thumbs} role="group" aria-label="Choose a photo">
          {photos.map((img, i) => (
            <button
              key={img.url || i}
              type="button"
              className={clsx(s.thumb, i === active && s.thumbOn)}
              onClick={() => setActive(i)}
              aria-label={`Photo ${i + 1} of ${photos.length}`}
              aria-pressed={i === active}
            >
              <Img src={img.url} alt="" ratio={1} sizes="72px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Sizes, colours or lengths, as one row of buttons. Sold-out options stay visible but can't be picked. */
function VariantPicker({ product: p, value, onChange, error }) {
  const chosen = p.variants.find((v) => v.id === value);
  return (
    <fieldset className={s.option}>
      <legend>
        {p.variantLabel}
        {chosen && <span className={s.optionChosen}>: {chosen.label}</span>}
      </legend>
      <div className={s.variants} role="radiogroup" aria-label={p.variantLabel}>
        {p.variants.map((v) => (
          <button
            key={v.id}
            type="button"
            role="radio"
            className={s.variant}
            aria-checked={v.id === value}
            aria-disabled={!v.inStock || undefined}
            onClick={() => v.inStock && onChange(v.id)}
            title={v.inStock ? undefined : 'Sold out'}
          >
            {v.label}
            {v.price !== p.price && <small>{formatNaira(v.price)}</small>}
            {!v.inStock && <span className="visually-hidden"> (sold out)</span>}
          </button>
        ))}
      </div>
      {error && (
        <p className={s.fieldError} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** One hairline-ruled fold: About, How many yards, Delivery and payment. */
function Fold({ title, open, children }) {
  return (
    <details className={s.fold} open={open}>
      <summary>
        {title}
        <Plus size={16} aria-hidden="true" className={s.foldIcon} />
      </summary>
      <div className={s.foldBody}>{children}</div>
    </details>
  );
}

function YardageGuide() {
  return (
    <Fold title="How many yards do I need?">
      <dl className={s.yardage}>
        {YARDAGE_GUIDE.map((r) => (
          <div key={r.garment}>
            <dt>{r.garment}</dt>
            <dd>{r.yards}</dd>
          </div>
        ))}
      </dl>
      <p>
        A rough guide for an average adult. Taller frames, long sleeves and full skirts take more.
        Ask us on WhatsApp and we’ll tell you exactly.
      </p>
    </Fold>
  );
}

function ProductSkeleton() {
  return (
    <div className={s.productPage} aria-busy="true">
      <div className={s.detail}>
        <Skeleton height={480} radius={12} />
        <div style={{ display: 'grid', gap: 16 }}>
          <Skeleton height={48} width="70%" />
          <Skeleton height={24} width="30%" />
          <Skeleton lines={3} />
          <Skeleton height={160} radius={12} />
        </div>
      </div>
    </div>
  );
}

function Product({ p }) {
  const single = p.variants.length === 1 ? p.variants[0] : null;
  const [variantId, setVariantId] = useState(single?.inStock ? single.id : null);
  const [qty, setQty] = useState(p.minQty);
  const [errors, setErrors] = useState({});
  const [stickyShown, setStickyShown] = useState(false);
  const buyRef = useRef(null);
  const pickerRef = useRef(null);
  const add = useAddProductToCart();

  // "Sew it for me": only cloth sold by the yard can be made up.
  const cloth = p.unit === 'yard';
  const [finish, setFinish] = useState('cloth');
  const [styleId, setStyleId] = useState(null);
  const [notes, setNotes] = useState('');
  const [qtyNote, setQtyNote] = useState(null);
  const sewingStyles = useSewingStyles(cloth);
  const offers = sewingStyles.data || [];
  const sewing = finish === 'sew';
  const sewStyle = sewing ? offers.find((o) => o.id === styleId) || null : null;
  const fromPrice = offers.length ? Math.min(...offers.map((o) => o.price)) : null;

  const variant = p.variants.find((v) => v.id === variantId) || null;
  const hasVariants = p.variants.length > 0;
  const shelfItem = hasVariants ? variant || { inStock: p.inStock, left: null } : p;
  const unitPrice = variant?.price ?? p.price;
  const max = Math.min(PRODUCT_MAX_QTY, shelfItem.left ?? PRODUCT_MAX_QTY);
  const soldOut = !p.inStock || (variant && !variant.inStock);
  const perUnit = p.unit !== 'piece';
  const saving = p.compareAtPrice ? Math.round((1 - p.price / p.compareAtPrice) * 100) : 0;
  const stock =
    hasVariants && !variant ? (p.inStock ? 'In stock' : 'Sold out') : stockText(shelfItem, p.unit);
  const clothTotal = unitPrice * qty;
  const total = clothTotal + (sewStyle?.price || 0);
  // Fewer yards than the chosen style usually takes.
  const short = sewStyle?.yards && qty < sewStyle.yards[0];

  // Keep the quantity inside the chosen option's stock.
  useEffect(() => {
    setQty((n) => Math.max(p.minQty, Math.min(n, Math.max(p.minQty, max))));
  }, [max, p.minQty]);

  // Phones: show the sticky "Add to bag" bar once the buy box scrolls away.
  useEffect(() => {
    const el = buyRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([e]) =>
      setStickyShown(!e.isIntersecting && e.boundingClientRect.top < 0)
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const changeQty = (n) => {
    setQty(n);
    setQtyNote(null);
    setErrors({});
  };

  /** Picking a style tops the length up to what it usually takes, and says so. */
  const pickStyle = (st) => {
    setStyleId(st.id);
    setErrors({});
    const need = st.yards?.[0];
    if (need && qty < need && max >= need) {
      setQty(need);
      setQtyNote(`Set to ${need} yards, what ${withArticle(st.name)} usually takes.`);
    } else {
      setQtyNote(null);
    }
  };

  const submit = () => {
    if (hasVariants && !variant) {
      setErrors({ variant: `Choose a ${p.variantLabel.toLowerCase()} first.` });
      buyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (sewing && !sewStyle && offers.length) {
      setErrors({ 'sewing.style': 'Choose the style you’d like us to sew.' });
      pickerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setErrors({});
    add.mutate(
      {
        product: p.id,
        variant: variant?.id,
        qty,
        ...(sewStyle && { sewing: { style: sewStyle.id, notes: notes.trim() || undefined } }),
      },
      { onError: (err) => err.fields && setErrors({ ...err.fields, form: err.message }) }
    );
  };

  const description = (p.description || '').split(/\n{2,}/).filter(Boolean);
  const buyLabel = soldOut ? 'Sold out' : 'Add to bag';
  const styleError = errors['sewing.style'] || errors.sewing;

  return (
    <>
      <Seo
        title={p.name}
        description={(p.summary || p.description).slice(0, 155)}
        image={p.images[0]?.url}
        type="product"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: p.name,
          description: p.summary || p.description,
          image: p.images.map((i) => i.url),
          category: p.category?.name,
          offers: {
            '@type': 'Offer',
            priceCurrency: 'NGN',
            price: p.price,
            availability: `https://schema.org/${p.inStock ? 'InStock' : 'OutOfStock'}`,
          },
        }}
      />
      <div className={s.productPage}>
        <nav aria-label="Breadcrumb" className={s.crumbs}>
          <PrefetchLink to="/market">Market</PrefetchLink>
          {p.category && (
            <>
              <span aria-hidden="true">/</span>
              <PrefetchLink to={`/market/c/${p.category.slug}`}>{p.category.name}</PrefetchLink>
            </>
          )}
          <span aria-hidden="true">/</span>
          <span aria-current="page">{p.name}</span>
        </nav>

        <div className={s.detail}>
          <Gallery images={p.images} name={p.name} />

          <div className={s.info}>
            <header className={s.infoHead}>
              {p.category && <p className={s.eyebrow}>{p.category.name}</p>}
              <h1 className={s.name}>{p.name}</h1>
              <div className={s.priceRow}>
                <span className={s.price}>
                  {formatNaira(unitPrice)}
                  {perUnit && <span className={s.per}> per {unitLabel(p.unit)}</span>}
                </span>
                {p.compareAtPrice && (
                  <>
                    <s className={s.was}>
                      <span className="visually-hidden">was </span>
                      {formatNaira(p.compareAtPrice)}
                    </s>
                    {saving > 0 && <span className={s.saving}>Save {saving}%</span>}
                  </>
                )}
              </div>
              {p.summary && <p className={s.summary}>{p.summary}</p>}
            </header>

            <div className={s.buy} ref={buyRef}>
              {hasVariants && (
                <VariantPicker
                  product={p}
                  value={variantId}
                  onChange={(id) => {
                    setVariantId(id);
                    setErrors({});
                  }}
                  error={errors.variant}
                />
              )}

              {cloth && !soldOut && (
                <FinishChoice
                  value={finish}
                  onChange={(v) => {
                    setFinish(v);
                    setErrors({});
                    if (v === 'cloth') setQtyNote(null);
                  }}
                  fromPrice={fromPrice}
                />
              )}

              {sewing && !soldOut && (
                <div className={s.sewing} ref={pickerRef}>
                  <StylePicker
                    query={sewingStyles}
                    value={styleId}
                    onChange={pickStyle}
                    error={styleError}
                  />
                  {sewStyle && (
                    <p className={s.sewFacts}>
                      {upperFirst(withArticle(sewStyle.name))} usually takes{' '}
                      {yardsText(sewStyle.yards) || 'a few yards'}.
                      Ready about {sewStyle.turnaroundDays} days after we have your measurements.
                    </p>
                  )}
                </div>
              )}

              <div className={s.qtyBlock}>
                <div className={s.qtyHead}>
                  <span className={s.blockLabel}>
                    {perUnit ? `How many ${unitLabel(p.unit, 2)}` : 'Quantity'}
                  </span>
                  <span
                    className={clsx(s.stock, shelfItem.left && s.stockLow, soldOut && s.stockOut)}
                  >
                    {stock}
                  </span>
                </div>
                {!soldOut && (
                  <QtyStepper
                    value={qty}
                    onChange={changeQty}
                    min={p.minQty}
                    max={Math.max(p.minQty, max)}
                    unit={perUnit ? p.unit : undefined}
                    label={`How many ${unitLabel(p.unit, 2)}`}
                  />
                )}
                {p.minQty > 1 && !soldOut && (
                  <p className={s.minNote}>
                    Sold from {p.minQty} {unitLabel(p.unit, p.minQty)}.
                  </p>
                )}
                {qtyNote && !short && (
                  <p className={s.minNote} role="status">
                    {qtyNote}
                  </p>
                )}
                {short && (
                  <p className={s.advice} role="status">
                    {max >= sewStyle.yards[0] ? (
                      <>
                        {upperFirst(withArticle(sewStyle.name))} usually takes{' '}
                        {yardsText(sewStyle.yards)}.{' '}
                        <button type="button" onClick={() => changeQty(sewStyle.yards[0])}>
                          Make it {sewStyle.yards[0]} yards
                        </button>
                      </>
                    ) : (
                      <>
                        Only {max} {unitLabel(p.unit, max)} left: {withArticle(sewStyle.name)} usually takes{' '}
                        {yardsText(sewStyle.yards)}. Message us and we’ll advise.
                      </>
                    )}
                  </p>
                )}
              </div>

              {sewing && !soldOut && (
                <label className={s.notes}>
                  <span className={s.blockLabel}>
                    A note for your tailor <span className={s.optional}>optional</span>
                  </span>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={300}
                    rows={2}
                    placeholder="Short sleeves, a high collar, room to move…"
                  />
                </label>
              )}

              {!soldOut && (
                <dl className={s.totals}>
                  <div>
                    <dt>
                      {sewing ? 'Cloth' : 'Total'} · {qty} {unitLabel(p.unit, qty)}
                    </dt>
                    <dd>{formatNaira(clothTotal)}</dd>
                  </div>
                  {sewStyle && (
                    <>
                      <div>
                        <dt>Sewing · {sewStyle.name}</dt>
                        <dd>{formatNaira(sewStyle.price)}</dd>
                      </div>
                      <div className={s.grand}>
                        <dt>Total</dt>
                        <dd>{formatNaira(total)}</dd>
                      </div>
                    </>
                  )}
                </dl>
              )}

              {(errors.qty || errors.form) && !errors.variant && !styleError && (
                <p className={s.fieldError} role="alert">
                  {errors.form || errors.qty}
                </p>
              )}
              <Button
                size="lg"
                fullWidth
                iconLeft={<ShoppingBag size={17} />}
                onClick={submit}
                loading={add.isPending}
                disabled={soldOut}
                className={s.buyButton}
              >
                {buyLabel}
              </Button>
              {sewing && !soldOut && (
                <p className={s.minNote}>
                  We’ll ask for your measurements at checkout: use a saved set, add them, or come in
                  and we’ll take them. The cloth is paid in full; the sewing can go on a deposit.
                </p>
              )}
            </div>

            <div className={s.folds}>
              {(description.length > 0 || p.details.length > 0) && (
                <Fold title={`About this ${cloth ? 'cloth' : 'piece'}`} open>
                  {description.map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                  {p.details.length > 0 && (
                    <ul className={s.details}>
                      {p.details.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  )}
                </Fold>
              )}
              {cloth && <YardageGuide />}
              <Fold title="Delivery and payment">
                <ul className={s.details}>
                  <li>
                    {perUnit ? 'Cut and packed' : 'Packed'} within two days of your order
                    {cloth ? '; sewn pieces once they’re finished.' : '.'}
                  </li>
                  <li>Collect free from our Kano workshop, or we deliver anywhere in Nigeria.</li>
                  <li>
                    {cloth
                      ? 'The cloth is paid in full at checkout. If we sew it, the sewing can go on a deposit.'
                      : 'Paid in full at checkout, alongside anything else in your bag.'}
                  </li>
                </ul>
              </Fold>
            </div>
          </div>
        </div>

        {p.related.length > 0 && (
          <section className={s.related} aria-labelledby="related-title">
            <h2 id="related-title" className={s.relatedTitle}>
              More from {p.category ? p.category.name.toLowerCase() : 'the Market'}
            </h2>
            <div className={s.grid}>
              {p.related.map((r) => (
                <ProductCard key={r.id} product={r} />
              ))}
            </div>
          </section>
        )}
      </div>

      <div
        className={clsx(s.sticky, stickyShown && s.stickyShown)}
        data-sticky-cta={stickyShown || undefined}
        aria-hidden={!stickyShown}
      >
        <div>
          <p className={s.stickyLabel}>
            {sewStyle ? `${sewStyle.name} in ${p.name}` : p.name}
            {variant ? ` · ${variant.label}` : ''}
          </p>
          <p className={s.stickyPrice}>{formatNaira(total)}</p>
        </div>
        <Button
          onClick={submit}
          loading={add.isPending}
          disabled={soldOut}
          tabIndex={stickyShown ? 0 : -1}
          iconLeft={<ShoppingBag size={15} />}
        >
          {buyLabel}
        </Button>
      </div>
    </>
  );
}

export default function ProductPage() {
  const { slug } = useParams();
  const { data, isLoading, isError, error } = useQuery(productQuery(slug));
  if (isLoading) return <ProductSkeleton />;
  if (isError) {
    return (
      <div className={s.productPage}>
        <Seo title="Not found" noindex />
        <EmptyState
          icon={<Store />}
          title="We couldn’t find that"
          description={error.message}
          action={<Button to="/market">Back to the Market</Button>}
        />
      </div>
    );
  }
  // Keyed by product so choices reset when you follow a "More from" link.
  return <Product key={data.id} p={data} />;
}
