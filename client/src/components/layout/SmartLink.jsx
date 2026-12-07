import { PrefetchLink } from './PrefetchLink';

/** Links an admin types in: pages on this site prefetch and route; anything else opens in a new tab. */
export function SmartLink({ to, children, ...rest }) {
  if (/^https?:\/\//.test(to)) {
    return (
      <a href={to} target="_blank" rel="noreferrer" {...rest}>
        {children}
      </a>
    );
  }
  return (
    <PrefetchLink to={to} {...rest}>
      {children}
    </PrefetchLink>
  );
}
