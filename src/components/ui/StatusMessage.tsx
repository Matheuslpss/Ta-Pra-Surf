import styles from './StatusMessage.module.css';

interface StatusMessageProps {
  kind: 'loading' | 'error';
  message: string;
  onRetry?: () => void;
  /** version for dark backgrounds */
  dark?: boolean;
}

/** Friendly loading or error message, with a retry button. */
export function StatusMessage({ kind, message, onRetry, dark }: StatusMessageProps) {
  return (
    <div className={`${styles.box} ${dark ? styles.dark : ''}`} role={kind === 'error' ? 'alert' : 'status'}>
      <p className={styles.text}>
        {kind === 'loading' && <span className={styles.pulse} aria-hidden="true" />}
        {message}
      </p>
      {kind === 'error' && onRetry && (
        <button type="button" className={styles.retry} onClick={onRetry}>
          Tentar de novo
        </button>
      )}
    </div>
  );
}
