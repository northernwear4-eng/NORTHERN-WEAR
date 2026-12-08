import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Scissors, Search, Store } from 'lucide-react';
import { PRODUCT_SORT_LABELS, PRODUCT_SORTS } from '@northwear/shared/constants';
import { marketApi, qk } from '@/lib/endpoints';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Img } from '@/components/ui/Img';
import { ProductCard, ProductCardSkeleton } from '@/components/market/ProductCard';
import {
  ClothRoom,
  MarketHero,
  ServicesStrip,
  ShelfRail,
  TheEdit,
} from '@/components/market/MarketSections';
import s from './market.module.scss';

const PAGE_SIZE = 24;
const LEAD =
  'Ready-to-wear kaftans and jalabiya, shadda and lace by the yard, caps and the small things that finish an outfit. All of it from our Kano workshop, ready to go.';

/** A shelf's own opening: its name and story beside its photograph. */
function ShelfHeader({ category, total }) {
  return (
    <header className={s.shelfHead}>
      <div className={s.shelfHeadCopy}>
        <nav aria-label="Breadcrumb" className={s.crumbs}>
          <PrefetchLink to="/market">Market</PrefetchLink>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{category.name}</span>
        </nav>
        <h1 className={s.shelfTitle}>{category.name}</h1>
        {category.description && <p className={s.shelfLead}>{category.description}</p>}
        <p className={s.shelfCount}>
          {total ?? category.count} {(total ?? category.count) === 1 ? 'piece' : 'pieces'}
          {category.defaultUnit === 'yard' ? ' · sold by the yard' : ''}
        </p>
      </div>
      {category.image?.url && (
        <div className={s.shelfHeadImg}>
          <Img
            src={category.image.url}
            alt=""
            ratio={4 / 3}
            sizes="(min-width: 768px) 50vw, 100vw"
            priority
          />
        </div>
      )}
    </header>
  );
}

export default function MarketPage() {
  const { categorySlug } = useParams();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const sort = params.get('sort') || 'featured';
  const inStock = params.get('stock') === '1';
  const [search, setSearch] = useState(q);
  const sentinel = useRef(null);
  const listing = useRef(null);
  const front = !categorySlug;

  const set = (k, v) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v && !(k === 'sort' && v === 'featured')) n.set(k, v);
        else n.delete(k);
        return n;
      },
      { replace: true, preventScrollReset: true }
    );

  // Debounced search box → URL
  useEffect(() => {
    const t = setTimeout(() => search.trim() !== q && set('q', search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arriving on the front page with a search or filter: go straight to the results.
  useEffect(() => {
    if (front && (q || inStock)) listing.current?.scrollIntoView({ block: 'start' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: categories = [] } = useQuery({
    queryKey: qk.marketCategories,
    queryFn: marketApi.categories,
    staleTime: 10 * 60_000,
  });
  const query = {
    ...(categorySlug && { category: categorySlug }),
    ...(q && { q }),
    ...(inStock && { inStock: '1' }),
    sort,
    limit: PAGE_SIZE,
  };
  const list = useInfiniteQuery({
    queryKey: qk.marketProducts(query),
    queryFn: ({ pageParam }) => marketApi.products({ ...query, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.page < last.meta.pages ? last.meta.page + 1 : undefined),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const products = list.data?.pages.flatMap((p) => p.data) || [];
  const meta = list.data?.pages[0]?.meta;
  const total = meta?.total ?? 0;
  const category = categorySlug
    ? meta?.category || categories.find((c) => c.slug === categorySlug)
    : null;
  const missingCategory = categorySlug && meta && !meta.category && !list.isPlaceholderData;
  const clothShelves = categories.filter((c) => c.defaultUnit === 'yard');

  // Infinite scroll, with a button as the fallback.
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(
      ([e]) =>
        e.isIntersecting && list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage(),
      { rootMargin: '800px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [list.hasNextPage, list.isFetchingNextPage, list.fetchNextPage]); // eslint-disable-line react-hooks/exhaustive-deps

  const clear = () => {
    setSearch('');
    setParams({}, { replace: true });
  };

  const lead = category?.description || LEAD;

  return (
    <>
      <Seo
        title={
          category
            ? `${category.name} · Market`
            : 'Market: ready-to-wear, cloth by the yard and caps'
        }
        description={lead.slice(0, 155)}
        image={category?.image?.url}
      />

      {front ? (
        <MarketHero clothShelf={clothShelves[0]?.slug} />
      ) : category ? (
        <ShelfHeader category={category} total={list.isPlaceholderData ? null : meta?.total} />
      ) : (
        <header className={s.shelfHead}>
          <div className={s.shelfHeadCopy}>
            <nav aria-label="Breadcrumb" className={s.crumbs}>
              <PrefetchLink to="/market">Market</PrefetchLink>
            </nav>
            <h1 className={s.shelfTitle}>The Market</h1>
          </div>
        </header>
      )}

      <div className={s.page}>
        {front && categories.length > 0 && <ShelfRail categories={categories} />}
        {front && <TheEdit />}
        {front && <ClothRoom clothShelves={clothShelves} />}

        <section
          className={clsx(s.listing, front && s.listingFront)}
          id="products"
          ref={listing}
          aria-label={front ? 'Everything in the Market' : `${category?.name || 'Shelf'} pieces`}
        >
          {front && (
            <div className={s.listingHead}>
              <p className={s.eyebrow}>The whole Market</p>
              <h2 className={s.listingTitle}>Everything</h2>
            </div>
          )}

          <div className={s.filters}>
            <nav className={s.tabs} aria-label="Market shelves">
              <PrefetchLink
                to={{ pathname: '/market', search: params.toString() }}
                className={clsx(s.tab, !categorySlug && s.tabOn)}
                aria-current={!categorySlug ? 'page' : undefined}
                preventScrollReset
              >
                All
              </PrefetchLink>
              {categories.map((c) => (
                <PrefetchLink
                  key={c.id}
                  to={{ pathname: `/market/c/${c.slug}`, search: params.toString() }}
                  className={clsx(s.tab, categorySlug === c.slug && s.tabOn)}
                  aria-current={categorySlug === c.slug ? 'page' : undefined}
                  preventScrollReset
                >
                  {c.name}
                </PrefetchLink>
              ))}
            </nav>
            <div className={s.tools}>
              <p className={s.count} aria-live="polite">
                {list.isLoading
                  ? 'Opening the shelves…'
                  : `${total} ${total === 1 ? 'piece' : 'pieces'}${q ? ` for “${q}”` : ''}`}
              </p>
              <label className={s.search}>
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search"
                  aria-label="Search the Market"
                />
              </label>
              <label className={s.check}>
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={() => set('stock', inStock ? '' : '1')}
                />
                In stock only
              </label>
              <label className={s.sort}>
                <span>Sort</span>
                <select value={sort} onChange={(e) => set('sort', e.target.value)}>
                  {PRODUCT_SORTS.values.map((v) => (
                    <option key={v} value={v}>
                      {PRODUCT_SORT_LABELS[v]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {category?.defaultUnit === 'yard' && (
            <p className={s.sewNote}>
              <Scissors size={15} aria-hidden="true" />
              <span>
                Every cloth here can be sewn for you. Choose <strong>Sew it for me</strong> on the
                cloth’s page and pick a style.
              </span>
            </p>
          )}

          {missingCategory ? (
            <EmptyState
              icon={<Store />}
              title="That shelf has moved"
              description="It may have been renamed or emptied. Everything else is still here."
              action={<Button to="/market">See the whole Market</Button>}
            />
          ) : list.isLoading ? (
            <div className={s.grid}>
              {Array.from({ length: 8 }, (_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          ) : list.isError ? (
            <EmptyState
              title="We couldn’t open the Market"
              description="Check your connection and try again."
              action={<Button onClick={() => list.refetch()}>Try again</Button>}
            />
          ) : products.length === 0 ? (
            <EmptyState
              icon={<Search />}
              title="Nothing matches yet"
              description="Try a different word, or another shelf. If you’re after a particular cloth, ask us: we can usually find it."
              action={
                <div className={s.emptyActions}>
                  <Button variant="secondary" onClick={clear}>
                    Show everything
                  </Button>
                  <Button variant="ghost" to="/contact">
                    Ask us to source it
                  </Button>
                </div>
              }
            />
          ) : (
            <div className={clsx(s.grid, list.isPlaceholderData && s.stale)}>
              {products.map((p, i) => (
                <ProductCard key={p.id} product={p} priority={i < 4 && !front} />
              ))}
              {list.isFetchingNextPage &&
                Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={`more-${i}`} />)}
            </div>
          )}

          <div ref={sentinel} aria-hidden="true" />
          {list.hasNextPage && !list.isFetchingNextPage && (
            <div className={s.more}>
              <Button variant="secondary" onClick={() => list.fetchNextPage()}>
                Show more
              </Button>
            </div>
          )}
        </section>

        <ServicesStrip />
      </div>
    </>
  );
}
