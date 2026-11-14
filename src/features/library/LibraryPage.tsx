import { useCallback, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Toast } from '../../components/ui/Toast';
import type { LibraryEntry } from '../../lib/parsing/model';
import { AccessCodeDialog } from '../access/AccessCodeDialog';
import { useAccessStore } from '../access/accessStore';
import type { ImportError } from '../import/importErrors';
import { useImport } from '../import/useImport';
import { useSharedImport } from '../import/useSharedImport';
import { AddPaperForm } from './AddPaperForm';
import { ImportStatus } from './ImportStatus';
import { PaperList } from './PaperList';
import { StorageUsage } from './StorageUsage';
import { useLibraryStore } from './libraryStore';
import styles from './LibraryPage.module.css';

type ImportInput = { url: string } | { file: File };
type Pending = { kind: 'one'; entry: LibraryEntry } | { kind: 'all' } | null;

export function LibraryPage() {
  const navigate = useNavigate();
  const entries = useLibraryStore((s) => s.entries);
  const { run, stage, error, existing, reset } = useImport();
  const fileRef = useRef<HTMLInputElement>(null);
  const lastInput = useRef<ImportInput | null>(null);
  const [dismissedError, setDismissedError] = useState<ImportError | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dropMessage, setDropMessage] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const codeOpen = error?.code === 'needs_code' && dismissedError !== error;

  const start = useCallback(
    async (input: ImportInput, force?: boolean) => {
      lastInput.current = input;
      setDropMessage(null);
      const paper = await (force === undefined ? run(input) : run(input, force));
      if (paper) navigate(`/read/${paper.id}`);
      return paper;
    },
    [run, navigate],
  );

  useSharedImport(start);

  const submitCode =(code: string) => {
    useAccessStore.getState().setCode(code);
    setDismissedError(error);
    if (lastInput.current) void start(lastInput.current);
  };

  const onFileChosen = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void start({ file });
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer?.files ?? []);
    const pdf = files.find((f) => f.type === 'application/pdf');
    if (pdf) void start({ file: pdf });
    else if (files.length) setDropMessage('Only PDF files can be uploaded.');
  };

  const importAgain = () => {
    const input = lastInput.current ?? (existing?.url ? { url: existing.url } : null);
    if (input) void start(input, true);
  };

  const confirmRemove = async () => {
    const p = pending;
    setPending(null);
    if (!p) return;
    if (p.kind === 'one') await useLibraryStore.getState().remove(p.entry.id);
    else await useLibraryStore.getState().clear();
    setToast('Removed');
  };

  const busy = stage !== null;
  const clearToast = useCallback(() => setToast(null), []);

  return (
    <div
      className={`${styles.page} ${dragging ? styles.dragging : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <h1 className={styles.srOnly}>Library</h1>
      <AddPaperForm
        busy={busy}
        message={dropMessage}
        onAdd={(url) => void start({ url })}
        onUploadClick={() => fileRef.current?.click()}
      />
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        data-testid="pdf-input"
        onChange={onFileChosen}
      />
      <ImportStatus stage={stage} error={error} onUpload={() => fileRef.current?.click()} />
      {existing && (
        <div className={styles.existing} role="status">
          <span>Already in your library</span>
          <Button onClick={() => navigate(`/read/${existing.id}`)}>Open</Button>
          <Button onClick={importAgain}>Import again</Button>
        </div>
      )}
      <PaperList entries={entries} onRemove={(entry) => setPending({ kind: 'one', entry })} />
      <footer className={styles.footer}>
        <StorageUsage refreshKey={entries.length} />
        {entries.length > 0 && <Button onClick={() => setPending({ kind: 'all' })}>Clear all</Button>}
      </footer>
      <AccessCodeDialog
        open={codeOpen}
        onSubmit={submitCode}
        onCancel={() => {
          setDismissedError(error);
          reset();
        }}
      />
      {pending && (
        <ConfirmDialog
          title={pending.kind === 'one' ? 'Remove paper' : 'Clear all'}
          message={
            pending.kind === 'one'
              ? `Remove "${pending.entry.title}" and its reading position from this device?`
              : 'Remove all papers and reading positions from this device?'
          }
          onConfirm={() => void confirmRemove()}
          onCancel={() => setPending(null)}
        />
      )}
      {toast && <Toast message={toast} onDone={clearToast} />}
    </div>
  );
}
