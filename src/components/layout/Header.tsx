import type { Route } from '../../lib/router';
import { PATHS } from '../../lib/router';
import { Link } from './Link';
import styles from './Header.module.css';

interface HeaderProps {
  route: Route;
}

const ITEMS = [
  { to: PATHS.mar, label: 'Painel do mar', page: 'mar' },
  { to: PATHS.pranchas, label: 'Pranchas', page: 'pranchas' },
  { to: PATHS.minhaPrancha, label: 'Minha prancha ideal', page: 'minha-prancha' },
] as const;

export function Header({ route }: HeaderProps) {
  return (
    <header className={styles.header}>
      <div className={`wrap ${styles.inner}`}>
        <Link to={PATHS.mar} className={styles.logo} aria-label="Tá pra surf, ir pro painel do mar">
          TÁ PRA SURF<span className={styles.dot}>.</span>
        </Link>
        <nav aria-label="Páginas">
          <ul className={styles.nav}>
            {ITEMS.map((item) => {
              const current = route.page === item.page;
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    aria-current={current ? 'page' : undefined}
                    className={current ? styles.current : undefined}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
