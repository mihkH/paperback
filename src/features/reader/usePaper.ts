import { useEffect, useState } from 'react';
import type { Paper } from '../../lib/parsing/model';
import { getPaper } from '../../lib/storage/papers';

export function usePaper(id: string | undefined): { paper: Paper | undefined; loading: boolean } {
  // The result is keyed by id so a changed id reads as loading rather than showing stale data.
  const [result, setResult] = useState<{ id: string | undefined; paper: Paper | undefined } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const done = (paper: Paper | undefined) => {
      if (!cancelled) setResult({ id, paper });
    };
    if (!id) {
      void Promise.resolve().then(() => done(undefined));
    } else {
      getPaper(id).then(done, () => done(undefined));
    }
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (!result || result.id !== id) return { paper: undefined, loading: true };
  return { paper: result.paper, loading: false };
}
