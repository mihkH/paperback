import { useEffect, useState } from 'react';
import type { ImageRef } from '../../lib/parsing/model';
import { getImage } from '../../lib/storage/papers';

export type ImageState = { status: 'loading' } | { status: 'missing' } | { status: 'ready'; url: string };

/** Resolves an ImageRef to a displayable URL. Blob URLs are revoked on unmount. */
export function useImageUrl(image: ImageRef | undefined): ImageState {
  const key = image?.type === 'blob' ? image.key : undefined;
  const remote = image?.type === 'remote' ? image.url : undefined;
  const [loaded, setLoaded] = useState<{ key: string; url: string | null } | null>(null);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    let objectUrl: string | undefined;
    getImage(key)
      .catch(() => undefined)
      .then((blob) => {
        if (cancelled) return;
        if (blob) objectUrl = URL.createObjectURL(blob);
        setLoaded({ key, url: objectUrl ?? null });
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [key]);

  if (remote) return { status: 'ready', url: remote };
  if (!key) return { status: 'missing' };
  if (!loaded || loaded.key !== key) return { status: 'loading' };
  return loaded.url ? { status: 'ready', url: loaded.url } : { status: 'missing' };
}
