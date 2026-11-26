import type { Verdict } from '../../lib/verdict';
import styles from './Tag.module.css';

interface TagProps {
  verdict: Verdict | null;
}

/** Sea rating tag used in the panel (CLÁSSICO, BOM, FLAT...). */
export function Tag({ verdict }: TagProps) {
  if (!verdict) return <span className={`${styles.tag} ${styles.empty}`}>SEM DADO</span>;
  return <span className={`${styles.tag} ${styles[verdict.tag]}`}>{verdict.label}</span>;
}
