import { forwardRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { preloadRoute } from '@/lib/routeRegistry';

const handlers = (to, { onMouseEnter, onFocus, onTouchStart }) => ({
  onMouseEnter: (e) => {
    preloadRoute(to);
    onMouseEnter?.(e);
  },
  onFocus: (e) => {
    preloadRoute(to);
    onFocus?.(e);
  },
  onTouchStart: (e) => {
    preloadRoute(to);
    onTouchStart?.(e);
  },
});

/** <Link> that prefetches the destination's code and data on hover, focus or touch. */
export const PrefetchLink = forwardRef(function PrefetchLink({ to, onMouseEnter, onFocus, onTouchStart, ...rest }, ref) {
  return <Link ref={ref} to={to} {...rest} {...handlers(to, { onMouseEnter, onFocus, onTouchStart })} />;
});

export const PrefetchNavLink = forwardRef(function PrefetchNavLink({ to, onMouseEnter, onFocus, onTouchStart, ...rest }, ref) {
  return <NavLink ref={ref} to={to} {...rest} {...handlers(to, { onMouseEnter, onFocus, onTouchStart })} />;
});
