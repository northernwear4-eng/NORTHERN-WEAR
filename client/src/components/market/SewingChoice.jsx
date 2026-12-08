/**
 * "Just the cloth" or "Sew it for me". Cloth sold by the yard can go out as it is, or be made
 * up into one of our styles before it's sent. Sewing adds that style's charge, and checkout then
 * asks for measurements, the same as any made-to-measure garment.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { marketApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { Img } from '@/components/ui/Img';
import s from './SewingChoice.module.scss';

export const sewingStylesQuery = {
  queryKey: qk.marketSewingStyles,
  queryFn: marketApi.sewingStyles,
  staleTime: 10 * 60_000,
};

/** The styles we sew from Market cloth. Fetched as soon as a cloth page opens, so the picker is instant. */
export const useSewingStyles = (enabled) => useQuery({ ...sewingStylesQuery, enabled });

/** "a Kaftan", "an Arewa Senator". */
export const withArticle = (name) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

/** "4–5 yards", "2 yards". */
export const yardsText = (y) => (y ? `${y[0] === y[1] ? y[0] : `${y[0]}–${y[1]}`} yards` : null);

const GENDER_TABS = [
  ['all', 'All'],
  ['men', 'Men'],
  ['women', 'Women'],
  ['kids', 'Children'],
];

/** Two large radio cards: the cloth as it is, or sewn. */
export function FinishChoice({ value, onChange, fromPrice }) {
  const options = [
    {
      value: 'cloth',
      title: 'Just the cloth',
      text: 'Cut to the length you choose and sent as it is.',
      meta: null,
    },
    {
      value: 'sew',
      title: 'Sew it for me',
      text: 'We cut and sew it to your measurements, then send the finished garment.',
      meta: fromPrice ? `Sewing from ${formatNaira(fromPrice)}` : null,
    },
  ];
  return (
    <fieldset className={s.finish}>
      <legend className={s.legend}>How would you like it?</legend>
      <div className={s.finishGrid}>
        {options.map((o) => (
          <label key={o.value} className={clsx(s.finishCard, value === o.value && s.finishOn)}>
            <input
              type="radio"
              name="finish"
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className={s.radio}
            />
            <span className={s.finishTitle}>{o.title}</span>
            <span className={s.finishText}>{o.text}</span>
            {o.meta && <span className={s.finishMeta}>{o.meta}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A row of style cards to choose from, filtered by who it's for. */
export function StylePicker({ query, value, onChange, error }) {
  const [tab, setTab] = useState('all');
  const styles = query.data || [];
  const tabs = GENDER_TABS.filter(
    ([g]) => g === 'all' || styles.some((st) => st.gender === g)
  );
  const shown = styles.filter((st) => tab === 'all' || st.gender === tab || st.gender === 'unisex');

  return (
    <fieldset className={s.picker} aria-describedby={error ? 'sew-style-error' : undefined}>
      <legend className={s.legend}>Choose the style</legend>
      {tabs.length > 2 && (
        <div className={s.tabs} role="group" aria-label="Show styles for">
          {tabs.map(([g, label]) => (
            <button
              key={g}
              type="button"
              className={clsx(s.tab, tab === g && s.tabOn)}
              aria-pressed={tab === g}
              onClick={() => setTab(g)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {query.isLoading ? (
        <div className={s.styles} aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <span key={i} className={clsx(s.styleCard, s.skeleton)} />
          ))}
        </div>
      ) : query.isError || styles.length === 0 ? (
        <p className={s.quiet}>
          We can’t show the styles just now. Add the cloth as it is and message us on WhatsApp:
          we’ll arrange the sewing with you.
        </p>
      ) : (
        <div className={s.styles}>
          {shown.map((st) => (
            <label key={st.id} className={clsx(s.styleCard, value === st.id && s.styleOn)}>
              <input
                type="radio"
                name="sew-style"
                value={st.id}
                checked={value === st.id}
                onChange={() => onChange(st)}
                className={s.radio}
              />
              <span className={s.styleImg}>
                <Img src={st.image?.url} alt="" ratio={3 / 4} sizes="140px" />
                {value === st.id && (
                  <span className={s.tick} aria-hidden="true">
                    <Check size={14} strokeWidth={2.5} />
                  </span>
                )}
              </span>
              <span className={s.styleName}>{st.name}</span>
              <span className={s.styleMeta}>
                {formatNaira(st.price)}
                {st.yards && <> · {yardsText(st.yards)}</>}
              </span>
            </label>
          ))}
        </div>
      )}
      {error && (
        <p id="sew-style-error" className={s.error} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
