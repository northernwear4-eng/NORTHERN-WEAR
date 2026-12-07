import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowUp, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { GENDERS } from '@northwear/shared/constants';
import { catalogueApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { Img } from '@/components/ui/Img';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { StyleCard, StyleCardSkeleton } from '@/components/catalogue/StyleCard';
import { QuickView } from '@/components/catalogue/QuickView';
import s from './catalogue.module.scss';

const PAGE_SIZE = 12;
const GENDER_LABELS = { men: 'Men', women: 'Women', kids: 'Children', unisex: 'Unisex' };
const PRICE_BANDS = [
  { key: 'u40', label: 'Under ₦40,000', max: 40000 },
  { key: '40-90', label: '₦40,000 – ₦90,000', min: 40000, max: 90000 },
  { key: '90-150', label: '₦90,000 – ₦150,000', min: 90000, max: 150000 },
  { key: '150', label: '₦150,000 and above', min: 150000 },
];
const SORTS = [
  { value: 'featured', label: 'Our picks' },
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
];

const csv = (v) => (v ? v.split(',').filter(Boolean) : []);

/** Filter state lives in the URL: shareable, survives refresh, and Back works. */
function useFilters() {
  const [params, setParams] = useSearchParams();
  const f = {
    category: csv(params.get('category')),
    gender: csv(params.get('gender')),
    occasion: csv(params.get('occasion')),
    price: params.get('price') || '',
    tryOn: params.get('tryOn') === 'true',
    sort: params.get('sort') || 'featured',
    q: params.get('q') || '',
  };
  const set = (patch) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(patch).forEach(([k, v]) => {
          const val = Array.isArray(v) ? v.join(',') : v === true ? 'true' : v;
          if (!val || (k === 'sort' && val === 'featured')) next.delete(k);
          else next.set(k, val);
        });
        return next;
      },
      { replace: true, preventScrollReset: true }
    );
  const toggle = (key, value) => set({ [key]: f[key].includes(value) ? f[key].filter((x) => x !== value) : [...f[key], value] });
  const clear = () => set({ category: [], gender: [], occasion: [], price: '', tryOn: '', q: '' });
  const count = f.category.length + f.gender.length + f.occasion.length + (f.price ? 1 : 0) + (f.tryOn ? 1 : 0) + (f.q ? 1 : 0);
  return { f, set, toggle, clear, count };
}

function toQuery(f, collection) {
  const band = PRICE_BANDS.find((b) => b.key === f.price);
  return {
    limit: PAGE_SIZE,
    sort: f.sort,
    ...(f.category.length && { category: f.category.join(',') }),
    ...(f.gender.length && { gender: f.gender.join(',') }),
    ...(f.occasion.length && { occasion: f.occasion.join(',') }),
    ...(band?.min != null && { minPrice: band.min }),
    ...(band?.max != null && { maxPrice: band.max }),
    ...(f.tryOn && { tryOn: 'true' }),
    ...(f.q && { q: f.q }),
    ...(collection && { collection }),
  };
}

function FilterGroups({ options, filters, showSort }) {
  const { f, toggle, set } = filters;
  return (
    <div className={s.groups}>
      {showSort && (
        <fieldset className={s.group}>
          <legend>Sort by</legend>
          <div className={s.radioList}>
            {SORTS.map((o) => (
              <label key={o.value} className={s.radio}>
                <input type="radio" name="sort" checked={f.sort === o.value} onChange={() => set({ sort: o.value })} />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset className={s.group}>
        <legend>For</legend>
        <div className={s.checkChips}>
          {(options?.genders || GENDERS.values.map((v) => ({ value: v }))).map((g) => (
            <button key={g.value} type="button" className={clsx(s.chip, f.gender.includes(g.value) && s.chipOn)} aria-pressed={f.gender.includes(g.value)} onClick={() => toggle('gender', g.value)}>
              {GENDER_LABELS[g.value] || g.value}
              {g.count != null && <span className={s.count}>{g.count}</span>}
            </button>
          ))}
        </div>
      </fieldset>
      {options?.occasions?.length > 0 && (
        <fieldset className={s.group}>
          <legend>Occasion</legend>
          <div className={s.checkChips}>
            {options.occasions.map((o) => (
              <button key={o.value} type="button" className={clsx(s.chip, f.occasion.includes(o.value) && s.chipOn)} aria-pressed={f.occasion.includes(o.value)} onClick={() => toggle('occasion', o.value)}>
                {o.label}
                <span className={s.count}>{o.count}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset className={s.group}>
        <legend>Price</legend>
        <div className={s.radioList}>
          {PRICE_BANDS.map((b) => (
            <label key={b.key} className={s.radio}>
              <input type="radio" name="price" checked={f.price === b.key} onChange={() => set({ price: b.key })} onClick={() => f.price === b.key && set({ price: '' })} />
              <span>{b.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className={s.group}>
        <legend>Try-on</legend>
        <label className={s.switch}>
          <input type="checkbox" checked={f.tryOn} onChange={(e) => set({ tryOn: e.target.checked })} />
          <span className={s.switchTrack} aria-hidden="true" />
          <span>Only styles I can try on</span>
        </label>
      </fieldset>
    </div>
  );
}

export default function CataloguePage() {
  const { slug } = useParams();
  const filters = useFilters();
  const { f, set, toggle, clear, count } = filters;
  const isMobile = useIsMobile();
  const [panelOpen, setPanelOpen] = useState(false);
  const [quick, setQuick] = useState(null);
  const [search, setSearch] = useState(f.q);
  const [showTop, setShowTop] = useState(false);
  const sentinel = useRef(null);

  const query = toQuery(f, slug); // query keys hash by value, so a fresh object each render is fine
  const { data: options } = useQuery({ queryKey: qk.styleFilters, queryFn: catalogueApi.filters, staleTime: 10 * 60_000 });
  const { data: collections } = useQuery({ queryKey: qk.collections, queryFn: catalogueApi.collections, staleTime: 10 * 60_000 });
  const { data: collection, isError: collectionMissing } = useQuery({ queryKey: qk.collection(slug), queryFn: () => catalogueApi.collection(slug), enabled: !!slug, staleTime: 10 * 60_000 });

  const list = useInfiniteQuery({
    queryKey: qk.styles({ ...query, infinite: true }),
    queryFn: ({ pageParam }) => catalogueApi.styles({ ...query, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.hasMore ? last.meta.page + 1 : undefined),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const items = list.data?.pages.flatMap((p) => p.data) || [];
  const total = list.data?.pages[0]?.meta.total ?? 0;

  // Debounced search box → URL
  useEffect(() => {
    const t = setTimeout(() => search !== f.q && set({ q: search.trim() }), 350);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  // Infinite scroll
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage(), { rootMargin: '800px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [list.hasNextPage, list.isFetchingNextPage, list.fetchNextPage]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 1400);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const activeChips = [
    ...f.category.map((v) => ({ key: `c-${v}`, label: options?.categories.find((c) => c.value === v)?.label || v, remove: () => toggle('category', v) })),
    ...f.gender.map((v) => ({ key: `g-${v}`, label: GENDER_LABELS[v] || v, remove: () => toggle('gender', v) })),
    ...f.occasion.map((v) => ({ key: `o-${v}`, label: options?.occasions.find((o) => o.value === v)?.label || v, remove: () => toggle('occasion', v) })),
    ...(f.price ? [{ key: 'p', label: PRICE_BANDS.find((b) => b.key === f.price)?.label, remove: () => set({ price: '' }) }] : []),
    ...(f.tryOn ? [{ key: 't', label: 'Try-on ready', remove: () => set({ tryOn: '' }) }] : []),
    ...(f.q ? [{ key: 'q', label: `“${f.q}”`, remove: () => (setSearch(''), set({ q: '' })) }] : []),
  ];

  const title = slug ? collection?.name || 'Collection' : 'The Collections';
  const panelBody = <FilterGroups options={options} filters={filters} showSort={isMobile} />;
  const panelFooter = (
    <div className={s.panelFoot}>
      <Button variant="ghost" onClick={clear} disabled={!count}>
        Clear all
      </Button>
      <Button onClick={() => setPanelOpen(false)}>{list.isPlaceholderData ? 'Updating…' : `Show ${total} style${total === 1 ? '' : 's'}`}</Button>
    </div>
  );

  if (slug && collectionMissing) {
    return (
      <div className={s.page}>
        <EmptyState title="We couldn't find that collection" description="It may have been renamed or retired." action={<Button to="/collections">See all styles</Button>} />
      </div>
    );
  }

  return (
    <>
      <Seo title={title} description={collection?.description || 'Kaftans, babban riga, agbada, suits, abayas and bridal wear, cut to measure in Northern Nigeria.'} />

      <header className={clsx(s.hero, collection?.coverImage && s.heroImage)}>
        {collection?.coverImage && <Img src={collection.coverImage.url} alt="" fill priority sizes="100vw" className={s.heroBg} position="50% 35%" />}
        <div className={s.heroInner}>
          <p className={s.eyebrow}>{slug ? 'Collection' : 'Bespoke · Cut to measure'}</p>
          <h1 className={s.title}>{title}</h1>
          <p className={s.lead}>
            {slug
              ? collection?.description
              : 'Every piece is cut for you in our Kano workshop. Choose a style, try it on with your own photo, then make it yours.'}
          </p>
        </div>
      </header>

      <nav className={s.collections} aria-label="Collections">
        <div className={s.collectionsInner}>
          <PrefetchLink to="/collections" className={clsx(s.colLink, !slug && s.colOn)} aria-current={!slug ? 'page' : undefined}>
            All styles
          </PrefetchLink>
          {collections?.map((c) => (
            <PrefetchLink key={c.slug} to={`/collections/${c.slug}`} className={clsx(s.colLink, slug === c.slug && s.colOn)} aria-current={slug === c.slug ? 'page' : undefined}>
              {c.name}
            </PrefetchLink>
          ))}
        </div>
      </nav>

      <div className={s.page}>
        <div className={s.toolbar}>
          <div className={s.catChips} role="group" aria-label="Category">
            {options?.categories.map((c) => (
              <button key={c.value} type="button" className={clsx(s.chip, f.category.includes(c.value) && s.chipOn)} aria-pressed={f.category.includes(c.value)} onClick={() => toggle('category', c.value)}>
                {c.label}
              </button>
            ))}
          </div>
          <div className={s.toolRight}>
            <label className={s.search}>
              <Search size={16} aria-hidden="true" />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search styles" aria-label="Search styles" />
            </label>
            <Button variant="secondary" iconLeft={<SlidersHorizontal size={16} />} onClick={() => setPanelOpen(true)}>
              Filters{count ? ` · ${count}` : ''}
            </Button>
            <Select aria-label="Sort by" value={f.sort} onChange={(e) => set({ sort: e.target.value })} options={SORTS} className={s.sort} />
          </div>
        </div>

        <div className={s.resultBar}>
          <p className={s.resultCount} aria-live="polite">
            {list.isLoading ? 'Loading styles…' : `${total} style${total === 1 ? '' : 's'}`}
          </p>
          {activeChips.length > 0 && (
            <ul className={s.active}>
              {activeChips.map((c) => (
                <li key={c.key}>
                  <button type="button" className={s.activeChip} onClick={c.remove} aria-label={`Remove filter: ${c.label}`}>
                    {c.label} <X size={13} aria-hidden="true" />
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className={s.clearAll} onClick={() => (setSearch(''), clear())}>
                  Clear all
                </button>
              </li>
            </ul>
          )}
        </div>

        {/* Each card's name is an h3; this keeps the outline h1 → h2 → h3 for screen readers. */}
        <h2 className="visually-hidden">Styles</h2>
        {list.isLoading ? (
          <div className={s.grid}>
            {Array.from({ length: 8 }, (_, i) => (
              <StyleCardSkeleton key={i} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Sparkles />}
            title="Nothing matches all of those"
            description="Try removing a filter. Or tell us what you have in mind: we cut custom pieces all the time."
            action={
              <Button variant="secondary" onClick={() => (setSearch(''), clear())}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <div
            // Dimmed only while the last filter's styles stand in for the new ones, not for background refreshes.
            className={clsx(s.grid, list.isPlaceholderData && s.gridStale)}
          >
            {items.map((st, i) => (
              <StyleCard key={st.id} style={st} onQuickView={setQuick} priority={i < 4} />
            ))}
            {list.isFetchingNextPage && Array.from({ length: 4 }, (_, i) => <StyleCardSkeleton key={`more-${i}`} />)}
          </div>
        )}

        <div ref={sentinel} aria-hidden="true" />
        {list.hasNextPage && !list.isFetchingNextPage && (
          <div className={s.more}>
            <Button variant="secondary" onClick={() => list.fetchNextPage()}>
              Show more styles
            </Button>
          </div>
        )}
        {!list.hasNextPage && items.length > PAGE_SIZE && <p className={s.end}>You've seen every style{slug ? ' in this collection' : ''}.</p>}

        <aside className={s.priceNote}>
          <p>
            Prices are a starting point for the garment in our standard fabric. Your final price depends on the fabric and finishing you choose, and you'll see it before you pay. Most pieces from{' '}
            {options?.price?.min ? formatNaira(options.price.min) : '₦18,000'}.
          </p>
        </aside>
      </div>

      {isMobile ? (
        <Modal open={panelOpen} onClose={() => setPanelOpen(false)} title="Filters" footer={panelFooter}>
          {panelBody}
        </Modal>
      ) : (
        <Drawer open={panelOpen} onClose={() => setPanelOpen(false)} title="Filters" footer={panelFooter} width={400}>
          {panelBody}
        </Drawer>
      )}

      <QuickView style={quick} onClose={() => setQuick(null)} />

      {showTop && (
        <button type="button" className={s.toTop} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <ArrowUp size={16} aria-hidden="true" /> Back to top
        </button>
      )}
    </>
  );
}
