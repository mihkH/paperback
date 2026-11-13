import { useId, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { isIOS } from '../../lib/platform';
import styles from './AddPaperForm.module.css';

export const BAD_LINK_MESSAGE =
  "That doesn't look like a web link. Paste the full address starting with https://";

/** Returns a normalised http(s) URL, or null when the input isn't a web link. */
export function normalizeUrl(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (/^(www\.|doi\.org\/)/i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:' ? s : null;
  } catch {
    return null;
  }
}

type Props = {
  busy: boolean;
  message?: string | null;
  onAdd(url: string): void;
  onUploadClick(): void;
};

export function AddPaperForm({ busy, message, onAdd, onUploadClick }: Props) {
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  const inputId = useId();
  const errorId = useId();
  const canPaste = typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const url = normalizeUrl(value);
    if (!url) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onAdd(url);
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setValue(text.trim());
      setInvalid(false);
    } catch {
      /* clipboard permission denied: the user can paste manually */
    }
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <label htmlFor={inputId} className={styles.label}>
        Paper link
      </label>
      <div className={styles.row}>
        <input
          id={inputId}
          className={styles.input}
          type="url"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="https://"
          value={value}
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(e) => {
            setValue(e.target.value);
            setInvalid(false);
          }}
        />
        {canPaste && (
          <Button onClick={paste} disabled={busy}>
            Paste
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={busy}>
          Add
        </Button>
      </div>
      {invalid && (
        <p id={errorId} className={styles.error} role="alert">
          {BAD_LINK_MESSAGE}
        </p>
      )}
      {message && (
        <p className={styles.error} role="alert">
          {message}
        </p>
      )}
      <div className={styles.upload}>
        <Button onClick={onUploadClick} disabled={busy}>
          Upload PDF
        </Button>
        {isIOS() && <p className={styles.hint}>On iPhone: tap Upload PDF → Choose from Files.</p>}
      </div>
    </form>
  );
}
