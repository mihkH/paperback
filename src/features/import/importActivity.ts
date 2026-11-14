import { create } from 'zustand';

/** How many imports are running right now (the service-worker reload waits for 0). */
export const useImportActivity = create<{ running: number }>(() => ({ running: 0 }));

export async function trackImport<T>(work: () => Promise<T>): Promise<T> {
  useImportActivity.setState((s) => ({ running: s.running + 1 }));
  try {
    return await work();
  } finally {
    useImportActivity.setState((s) => ({ running: Math.max(0, s.running - 1) }));
  }
}
