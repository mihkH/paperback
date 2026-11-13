import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import styles from './AccessCodeDialog.module.css';

type Props = {
  open: boolean;
  onSubmit(code: string): void;
  onCancel(): void;
};

export function AccessCodeDialog({ open, onSubmit, onCancel }: Props) {
  const [value, setValue] = useState('');
  const titleId = useId();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const trimmed = value.trim();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (trimmed) onSubmit(trimmed);
  };

  return (
    <div
      className={styles.backdrop}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <form className={styles.form} onSubmit={submit}>
          <h2 id={titleId} className={styles.title}>
            Access code
          </h2>
          <p className={styles.help}>
            Enter the access code you were given to fetch papers from the web.
          </p>
          <label htmlFor={inputId} className={styles.label}>
            Access code
          </label>
          <input
            id={inputId}
            ref={inputRef}
            className={styles.input}
            type="text"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.secondary}
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={styles.primary}
              disabled={!trimmed}
            >
              Continue
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
