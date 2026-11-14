import { useCallback, useState } from 'react';
import type { Paper } from '../../lib/parsing/model';
import { trackImport } from './importActivity';
import { toImportError, type ImportError, type ImportStage } from './importErrors';
import { importFromFile, importFromUrl } from './importPaper';

export function useImport() {
  const [stage, setStage] = useState<ImportStage | null>(null);
  const [error, setError] = useState<ImportError | null>(null);
  const [existing, setExisting] = useState<Paper | null>(null);

  const run = useCallback(async (input: { url: string } | { file: File }, force?: boolean): Promise<Paper | null> => {
    setError(null);
    setExisting(null);
    setStage(null);
    try {
      const opts = { force, onStage: setStage };
      const r = await trackImport(() =>
        'url' in input ? importFromUrl(input.url, opts) : importFromFile(input.file, opts),
      );
      if (r.existed) {
        setExisting(r.paper);
        return null;
      }
      return r.paper;
    } catch (e) {
      setError(toImportError(e));
      return null;
    } finally {
      setStage(null);
    }
  }, []);

  const reset = useCallback(() => {
    setStage(null);
    setError(null);
    setExisting(null);
  }, []);

  return { run, stage, error, existing, reset };
}
