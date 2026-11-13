import type { ParsedDoc } from '../model';
import { EXTRACTORS } from './extractors';
import { genericExtractor } from './generic';
import type { Extractor } from './types';

export { extractMetadata } from './metadata';
export { blocksFromElements } from './blocks';

export function parseHtml(html: string, baseUrl: string, extractors: Extractor[] = EXTRACTORS): ParsedDoc {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const url = new URL(baseUrl);
  for (const ex of [...extractors, genericExtractor]) {
    if (!ex.matches(url, doc)) continue;
    const result = ex.extract(doc, baseUrl);
    if (result) return result;
  }
  return {
    sourceType: 'html',
    title: 'Untitled',
    authors: [],
    completeness: 'abstract-only',
    sections: [],
  };
}
