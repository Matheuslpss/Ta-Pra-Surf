import type { Beach } from '../../data/beaches';
import type { ConditionsByBeach } from '../../types/marine';
import { arrowTo, beachRange, seconds } from '../../lib/format';
import styles from './Ticker.module.css';

interface TickerProps {
  beaches: Beach[];
  data: ConditionsByBeach | null;
  error: string | null;
}

/** Builds the text "SAQUAREMA 1,0M ↗ 9S · ITACARÉ 1,4M ↗ 11S · ..." */
function buildItems(beaches: Beach[], data: ConditionsByBeach | null, error: string | null): string[] {
  if (!data) return [error ? 'SEM SINAL DO MAR AGORA' : 'LENDO O SWELL…'];
  return beaches.map((b) => {
    const c = data[b.id];
    if (!c) return `${b.short} —`;
    const dir = arrowTo(c.waveDirectionDeg);
    return `${b.short} ${beachRange(c.beachHeightM).replace(' M', 'M')}${dir ? ` ${dir}` : ''} ${seconds(c.wavePeriodS, '')}`;
  });
}

/**
 * Infinite loop strip. The content is rendered twice side by side and the
 * track moves exactly -50%: when the 2nd copy reaches where the 1st was,
 * the animation restarts without a jump.
 */
export function Ticker({ beaches, data, error }: TickerProps) {
  const items = buildItems(beaches, data, error);

  // repeat enough to cover wide screens even with little text
  const run = items.length < 4 ? [...items, ...items, ...items, ...items] : items;

  const copy = (hidden: boolean) => (
    <ul className={styles.group} aria-hidden={hidden || undefined}>
      {run.map((text, i) => (
        <li key={i}>
          {text}
          <span className={styles.sep} aria-hidden="true">
            ·
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={styles.ticker} role="region" aria-label="Ondas agora nas praias">
      <div className={styles.track}>
        {copy(false)}
        {copy(true)}
      </div>
    </div>
  );
}
