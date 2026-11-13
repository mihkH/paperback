import { useEffect, useState } from 'react';

/** "Storage used: X MB", or nothing when the browser can't estimate. */
export function StorageUsage({ refreshKey }: { refreshKey: number }) {
  const [usage, setUsage] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const estimate = typeof navigator !== 'undefined' ? navigator.storage?.estimate : undefined;
    if (!estimate) return;
    navigator.storage
      .estimate()
      .then((e) => {
        if (!cancelled && typeof e.usage === 'number') setUsage(e.usage);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (usage === null) return null;
  return <span>Storage used: {(usage / (1024 * 1024)).toFixed(1)} MB</span>;
}
