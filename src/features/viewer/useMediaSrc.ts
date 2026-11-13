import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchImageObjectUrl } from '../../lib/net/fetchClient';
import type { ImageRef } from '../../lib/parsing/model';
import { useAccessStore } from '../access/accessStore';
import { useImageUrl } from '../reader/useImageUrl';

export type MediaSrc =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'ready'; url: string; onError(): void }
  | { status: 'failed'; originalUrl?: string };

type Retry = { id: string; state: 'pending' | 'done' | 'failed'; url?: string };

/**
 * Resolves an ImageRef for the viewer. Blobs come from useImageUrl. A remote image that fails
 * to load is retried once through the proxy (when an access code exists); if that fails too,
 * the status becomes 'failed' so the UI can offer a link to the original.
 */
export function useMediaSrc(image: ImageRef | undefined): MediaSrc {
  const base = useImageUrl(image);
  const code = useAccessStore((s) => s.code);
  const remoteUrl = image?.type === 'remote' ? image.url : undefined;
  const id = image ? (image.type === 'remote' ? image.url : image.key) : '';
  const [retry, setRetry] = useState<Retry | null>(null);
  const attempted = useRef<string | null>(null);
  const currentId = useRef(id);
  const objectUrl = useRef<string | null>(null);

  const release = useCallback(() => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  // Revoke the retry object URL when the item changes and when the viewer unmounts.
  useEffect(() => {
    attempted.current = null;
    currentId.current = id;
    return release;
  }, [id, release]);

  const onError = useCallback(() => {
    if (!remoteUrl || attempted.current === id || !code) {
      setRetry({ id, state: 'failed' });
      return;
    }
    attempted.current = id;
    setRetry({ id, state: 'pending' });
    fetchImageObjectUrl(remoteUrl, code).then(
      (url) => {
        if (currentId.current !== id) {
          URL.revokeObjectURL(url);
          return;
        }
        release();
        objectUrl.current = url;
        setRetry({ id, state: 'done', url });
      },
      () => {
        if (currentId.current === id) setRetry({ id, state: 'failed' });
      },
    );
  }, [remoteUrl, id, code, release]);

  if (retry && retry.id === id) {
    if (retry.state === 'pending') return { status: 'loading' };
    if (retry.state === 'failed') return { status: 'failed', originalUrl: remoteUrl };
    if (retry.url) return { status: 'ready', url: retry.url, onError };
  }
  if (base.status === 'ready') return { status: 'ready', url: base.url, onError };
  return { status: base.status };
}
