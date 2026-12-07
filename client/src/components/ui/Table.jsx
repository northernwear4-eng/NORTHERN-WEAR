import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Columns3 } from 'lucide-react';
import { Skeleton } from './Skeleton';
import { Checkbox } from './Checkbox';
import s from './Table.module.scss';

/**
 * Data table for admin screens. Sorting and pagination are controlled (the
 * server does the work); column visibility is remembered per table.
 *
 * columns: [{ key, header, cell?(row), sortable?, align?, width?, hideable?, defaultHidden? }]
 * sort: { key, dir: 'asc'|'desc' }  onSortChange(sort)
 * pagination: { page, pages, total, limit, onPageChange(page) }
 * selectable + selected (Set of keys) + onSelectedChange(Set) + bulkActions(selectedKeys)
 */
export function Table({
  columns,
  rows = [],
  rowKey = (r) => r.id,
  loading,
  sort,
  onSortChange,
  pagination,
  selectable,
  selected = new Set(),
  onSelectedChange,
  bulkActions,
  empty,
  storageKey,
  caption,
  onRowClick,
}) {
  const [hidden, setHidden] = useState(() => {
    const fallback = columns.filter((c) => c.defaultHidden).map((c) => c.key);
    if (!storageKey) return new Set(fallback);
    try {
      const saved = JSON.parse(localStorage.getItem(`nw-cols:${storageKey}`));
      return new Set(saved ?? fallback);
    } catch {
      return new Set(fallback);
    }
  });
  const [menuOpen, setMenuOpen] = useState(false);
  // A table wider than the screen scrolls sideways: then it must be reachable by keyboard too.
  const scrollerRef = useRef(null);
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const check = () => setScrolls(el.scrollWidth > el.clientWidth + 1);
    const ro = new ResizeObserver(check);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    check();
    return () => ro.disconnect();
  }, []);
  const menuRef = useRef(null);

  useEffect(() => {
    if (storageKey) localStorage.setItem(`nw-cols:${storageKey}`, JSON.stringify([...hidden]));
  }, [hidden, storageKey]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e) => !menuRef.current?.contains(e.target) && setMenuOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [menuOpen]);

  const visible = useMemo(() => columns.filter((c) => !hidden.has(c.key)), [columns, hidden]);
  const hideable = columns.filter((c) => c.hideable);
  const keys = rows.map(rowKey);
  const allSelected = keys.length > 0 && keys.every((k) => selected.has(k));

  const toggleSort = (key) => {
    if (!onSortChange) return;
    const dir = sort?.key === key && sort.dir === 'asc' ? 'desc' : 'asc';
    onSortChange({ key, dir });
  };

  const toggleAll = () => onSelectedChange?.(allSelected ? new Set() : new Set(keys));
  const toggleOne = (k) => {
    const next = new Set(selected);
    next.has(k) ? next.delete(k) : next.add(k);
    onSelectedChange?.(next);
  };

  return (
    <div className={s.wrap}>
      {(hideable.length > 0 || (selectable && selected.size > 0)) && (
        <div className={s.toolbar}>
          <div className={s.bulk} aria-live="polite">
            {selectable && selected.size > 0 && (
              <>
                <span className={s.selectedCount}>{selected.size} selected</span>
                {bulkActions?.([...selected])}
              </>
            )}
          </div>
          {hideable.length > 0 && (
            <div className={s.colMenu} ref={menuRef}>
              <button type="button" className={s.colBtn} onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-haspopup="true">
                <Columns3 size={16} aria-hidden="true" /> Columns
              </button>
              {menuOpen && (
                <div className={s.menu} role="group" aria-label="Show columns">
                  {hideable.map((c) => (
                    <Checkbox
                      key={c.key}
                      label={c.header}
                      checked={!hidden.has(c.key)}
                      onChange={() => {
                        const next = new Set(hidden);
                        next.has(c.key) ? next.delete(c.key) : next.add(c.key);
                        setHidden(next);
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div ref={scrollerRef} className={s.scroller} {...(scrolls ? { tabIndex: 0, role: 'region', 'aria-label': caption ? `${caption} (scrolls sideways)` : 'Table (scrolls sideways)' } : {})}>
        <table className={s.table} aria-busy={loading || undefined}>
          {caption && <caption className="visually-hidden">{caption}</caption>}
          <thead>
            <tr>
              {selectable && (
                <th className={s.checkCol} scope="col">
                  <Checkbox aria-label="Select all rows" label={<span className="visually-hidden">Select all</span>} checked={allSelected} onChange={toggleAll} />
                </th>
              )}
              {visible.map((c) => {
                const active = sort?.key === c.key;
                const ariaSort = active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : c.sortable ? 'none' : undefined;
                return (
                  <th key={c.key} scope="col" style={{ width: c.width, textAlign: c.align }} aria-sort={ariaSort}>
                    {c.sortable ? (
                      <button type="button" className={clsx(s.sortBtn, active && s.sortActive)} onClick={() => toggleSort(c.key)}>
                        {c.header}
                        {active ? sort.dir === 'asc' ? <ArrowUp size={14} /> : <ArrowDown size={14} /> : <ArrowUpDown size={14} className={s.sortIdle} />}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: Math.min(pagination?.limit || 8, 10) }, (_, i) => (
                  <tr key={`sk-${i}`}>
                    {selectable && <td className={s.checkCol} />}
                    {visible.map((c) => (
                      <td key={c.key}>
                        <Skeleton height={14} width={`${50 + ((i * 7 + c.key.length * 13) % 45)}%`} />
                      </td>
                    ))}
                  </tr>
                ))
              : rows.map((row) => {
                  const k = rowKey(row);
                  return (
                    <tr key={k} className={clsx(onRowClick && s.clickable, selected.has(k) && s.rowSelected)} onClick={onRowClick ? () => onRowClick(row) : undefined}>
                      {selectable && (
                        <td className={s.checkCol} onClick={(e) => e.stopPropagation()}>
                          <Checkbox aria-label="Select row" label={<span className="visually-hidden">Select</span>} checked={selected.has(k)} onChange={() => toggleOne(k)} />
                        </td>
                      )}
                      {visible.map((c) => (
                        <td key={c.key} style={{ textAlign: c.align }}>
                          {c.cell ? c.cell(row) : row[c.key]}
                        </td>
                      ))}
                    </tr>
                  );
                })}
          </tbody>
        </table>
        {!loading && rows.length === 0 && <div className={s.empty}>{empty || 'Nothing here yet.'}</div>}
      </div>

      {pagination && pagination.total > 0 && (
        <div className={s.pager}>
          <span className={s.pagerText}>
            {(pagination.page - 1) * pagination.limit + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
          </span>
          <div className={s.pagerBtns}>
            <button type="button" className={s.pageBtn} disabled={pagination.page <= 1} onClick={() => pagination.onPageChange(pagination.page - 1)} aria-label="Previous page">
              <ChevronLeft size={18} />
            </button>
            <span className={s.pageNum}>
              Page {pagination.page} of {pagination.pages}
            </span>
            <button type="button" className={s.pageBtn} disabled={pagination.page >= pagination.pages} onClick={() => pagination.onPageChange(pagination.page + 1)} aria-label="Next page">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
