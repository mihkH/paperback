import type { ParsedDoc } from '../model';

export type Extractor = {
  name: string;
  matches(url: URL, doc: Document): boolean;
  extract(doc: Document, baseUrl: string): ParsedDoc | null;
};
