import styles from './Footer.module.css';

interface FooterProps {
  onReplayIntro: () => void;
}

export function Footer({ onReplayIntro }: FooterProps) {
  return (
    <footer className={styles.footer}>
      <div className={`wrap ${styles.inner}`}>
        <p className={styles.logo}>
          TÁ PRA SURF<span className={styles.dot}>.</span>
        </p>

        <div className={styles.cols}>
          <p>
            Dados do mar:{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo.com
            </a>{' '}
            (
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
              CC BY 4.0
            </a>
            )
          </p>
          <p className={styles.note}>
            Recomendações são aproximações pra quem está começando. Na dúvida, pergunte pro salva-vidas e pra galera
            local.
          </p>
          <button type="button" className={styles.replay} onClick={onReplayIntro}>
            <span aria-hidden="true">↺</span> Ver a intro de novo
          </button>
        </div>
      </div>
    </footer>
  );
}
