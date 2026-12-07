import { useNavigation } from 'react-router-dom';
import s from './NavigationProgress.module.scss';

/** Thin gold line while the next page's code or data is loading. */
export function NavigationProgress() {
  const navigation = useNavigation();
  const active = navigation.state !== 'idle';
  return <div className={s.bar} data-active={active || undefined} role="progressbar" aria-hidden={!active} aria-label="Loading page" />;
}
