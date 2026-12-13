/**
 * The two things in the admin top bar that everyone uses all day:
 *   GlobalSearch       one box for orders, customers, students, applicants and certificates
 *   NotificationsBell  what has happened since you last looked
 * Both follow the signed-in person's roles; the server decides what they may see.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Bell, CalendarDays, Camera, FileText, Loader2, Mail, Package, Scissors, Search, Star, UserPlus, X } from 'lucide-react';
import { deskApi, qk } from '@/lib/endpoints';
import { timeAgo } from '@/lib/format';
import { useDebounced } from '@/hooks/useDebounced';
import { useAuth } from '@/hooks/useAuth';
import { IconButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PrefetchLink } from './PrefetchLink';
import s from './AdminDesk.module.scss';

/** Close a popover when the pointer goes down anywhere outside `ref`. */
function useOutside(ref, open, close) {
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !ref.current?.contains(e.target) && close();
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [ref, open, close]);
}

/** Wraps the part of `text` that matches `q` in <mark>. */
function Highlight({ text, q }) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

const isTyping = (el) => el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/* ───────────────────────── Search ───────────────────────── */

export function GlobalSearch() {
  const { hasRole } = useAuth();
  const navigate = useNavigate();
  const listId = useId();
  const wrap = useRef(null);
  const input = useRef(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const term = useDebounced(q.trim(), 220);
  const ready = term.length >= 2;

  const { data, isFetching, isError } = useQuery({
    queryKey: qk.deskSearch(term),
    queryFn: ({ signal }) => deskApi.search(term, signal),
    enabled: ready,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

  // One flat list for the arrow keys; groups are only how it looks.
  const flat = useMemo(() => (ready && data ? data.groups.flatMap((g) => g.items) : []), [ready, data]);
  useEffect(() => setActive(0), [term]);

  // Ctrl/⌘ K anywhere, or "/" when not already typing, jumps to the box.
  useEffect(() => {
    const onKey = (e) => {
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !isTyping(document.activeElement))) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useOutside(wrap, open, () => setOpen(false));

  const go = (item) => {
    if (!item) return;
    setOpen(false);
    setQ('');
    input.current?.blur();
    navigate(item.to);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      if (flat.length) setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(flat[active]);
    } else if (e.key === 'Escape') {
      // Each press steps back: close the results, then clear the text, then leave the box
      // (on a phone that also brings the top-bar icons back).
      if (open) setOpen(false);
      else if (q) setQ('');
      else input.current?.blur();
    }
  };

  // Keep the highlighted row in view as the arrows move through a long list.
  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open, listId]);

  const placeholder = hasRole('admin', 'staff') ? 'Search orders, customers, people…' : 'Search your students…';
  const showPanel = open && q.trim().length >= 2;
  const waiting = q.trim() !== term || (isFetching && !data);
  let idx = -1;

  return (
    <div className={s.search} ref={wrap} role="search">
      <Search size={16} aria-hidden="true" className={s.searchIcon} />
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-label="Search the desk"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showPanel && flat.length ? `${listId}-${active}` : undefined}
        placeholder={placeholder}
        value={q}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {q ? (
        <button type="button" className={s.clear} aria-label="Clear search" onClick={() => (setQ(''), input.current?.focus())}>
          <X size={14} />
        </button>
      ) : (
        <kbd className={s.kbd} aria-hidden="true">
          Ctrl K
        </kbd>
      )}

      <div className={s.panel} hidden={!showPanel}>
        <p className={s.status} role="status" aria-live="polite">
          {showPanel && !waiting && data && !isError ? (data.total ? `${data.total} result${data.total > 1 ? 's' : ''}` : '') : ''}
        </p>
        <ul id={listId} role="listbox" aria-label="Search results" className={s.results}>
          {flat.length > 0 &&
            data.groups.map((g) => (
              <li key={g.key} role="presentation">
                <p className={s.groupLabel} role="presentation">
                  {g.label}
                </p>
                <ul role="group" aria-label={g.label}>
                  {g.items.map((item) => {
                    idx += 1;
                    const i = idx;
                    return (
                      <li
                        key={item.id}
                        id={`${listId}-${i}`}
                        role="option"
                        aria-selected={i === active}
                        className={s.option}
                        onPointerMove={() => setActive(i)}
                        onPointerDown={(e) => e.preventDefault() /* keep focus in the box */}
                        onClick={() => go(item)}
                      >
                        <span className={s.optionTitle}>
                          <Highlight text={item.title} q={term} />
                        </span>
                        {item.subtitle && <span className={s.optionSub}>{item.subtitle}</span>}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
        </ul>
        {waiting && !flat.length && (
          <p className={s.note}>
            <Loader2 size={14} className={s.spin} aria-hidden="true" /> Searching…
          </p>
        )}
        {!waiting && isError && <p className={s.note}>Search isn’t answering right now. Try again in a moment.</p>}
        {!waiting && !isError && data && !flat.length && (
          <p className={s.note}>
            Nothing for “{term}”. Try an order number, a phone number or part of a name.
          </p>
        )}
        {flat.length > 0 && (
          <p className={s.hint} aria-hidden="true">
            <kbd>↑</kbd> <kbd>↓</kbd> to move · <kbd>↵</kbd> to open · <kbd>Esc</kbd> to close
          </p>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── Notifications ───────────────────────── */

const KIND_ICON = { order: Package, assignment: Scissors, booking: CalendarDays, review: Star, application: UserPlus, message: Mail, stock: AlertTriangle, submission: FileText, style: Camera };

export function NotificationsBell() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const button = useRef(null);
  const panelId = useId();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: qk.deskNotifications,
    queryFn: deskApi.notifications,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  // Opening the bell counts as seeing everything in it. The dots stay while it's open,
  // so you can still tell what was new; the next refresh clears them.
  const seen = useMutation({
    mutationFn: deskApi.seen,
    onSuccess: () => qc.setQueryData(qk.deskNotifications, (old) => (old ? { ...old, unread: 0 } : old)),
  });

  const close = () => setOpen(false);
  useOutside(wrap, open, close);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && data?.unread) seen.mutate();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape' && open) {
      e.stopPropagation();
      close();
      button.current?.focus();
    }
  };

  const unread = data?.unread || 0;
  const items = data?.items || [];

  return (
    <div className={s.bellWrap} ref={wrap} onKeyDown={onKeyDown}>
      <IconButton ref={button} label={unread ? `Notifications, ${unread > 99 ? '99+' : unread} new` : 'Notifications'} onClick={toggle} aria-expanded={open} aria-controls={panelId} badge={unread}>
        <Bell />
      </IconButton>
      <div id={panelId} className={s.bellPanel} role="region" aria-label="Notifications" hidden={!open}>
        <div className={s.bellHead}>
          <p className={s.bellTitle}>Notifications</p>
          <span className={s.bellSub}>Last 14 days</span>
        </div>
        {isLoading && <p className={s.note}>Loading…</p>}
        {isError && (
          <p className={s.note}>
            We couldn’t check for news.{' '}
            <button type="button" className={s.linkBtn} onClick={() => refetch()}>
              Try again
            </button>
          </p>
        )}
        {data && !items.length && <EmptyState compact icon={<Bell />} title="All caught up" description="New orders, bookings, applications and messages show up here." />}
        {items.length > 0 && (
          <ul className={s.bellList}>
            {items.map((n) => {
              const Icon = KIND_ICON[n.kind] || Bell;
              return (
                <li key={n.id}>
                  <PrefetchLink to={n.to} className={s.bellItem} data-unread={n.unread || undefined} onClick={close}>
                    <span className={s.bellIcon} aria-hidden="true">
                      <Icon size={16} />
                    </span>
                    <span className={s.bellText}>
                      <span className={s.bellItemTitle}>
                        {n.unread && <span className="visually-hidden">New: </span>}
                        {n.title}
                      </span>
                      <span className={s.bellBody}>{n.body}</span>
                    </span>
                    <time className={s.bellTime} dateTime={n.at}>
                      {timeAgo(n.at)}
                    </time>
                  </PrefetchLink>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
