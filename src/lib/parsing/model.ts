export type Completeness = 'full' | 'abstract-only' | 'partial';

export type ImageRef = { type: 'remote'; url: string } | { type: 'blob'; key: string };

export type Block =
  | { kind: 'paragraph'; id: string; text: string; html?: string }
  | { kind: 'figure'; id: string; label?: string; caption: string; image: ImageRef }
  | { kind: 'table'; id: string; label?: string; caption: string; html?: string; image?: ImageRef };

export type Section = {
  id: string;
  heading: string;
  level: 1 | 2 | 3;
  blocks: Block[];
  children?: Section[];
};

export type Paper = {
  id: string;
  origin: 'url' | 'upload';
  url?: string;
  fileName?: string;
  sourceType: 'html' | 'pdf';
  title: string;
  authors: string[];
  journal?: string;
  published?: string;
  doi?: string;
  completeness: Completeness;
  sections: Section[];
  importedAt: string;
  lastOpenedAt: string;
};

export type ParsedDoc = Pick<
  Paper,
  'sourceType' | 'title' | 'authors' | 'journal' | 'published' | 'doi' | 'completeness' | 'sections'
> & { pdfUrl?: string };

export type LibraryEntry = {
  id: string;
  title: string;
  origin: Paper['origin'];
  sourceType: Paper['sourceType'];
  completeness: Completeness;
  url?: string;
  fileName?: string;
  importedAt: string;
  lastOpenedAt: string;
  progressPct: number;
};

/** Every block in document order (depth-first: a section's blocks, then its children). */
export function allBlocks(paper: Paper): { block: Block; section: Section }[] {
  const out: { block: Block; section: Section }[] = [];
  const walk = (sections: Section[]) => {
    for (const section of sections) {
      for (const block of section.blocks) out.push({ block, section });
      if (section.children) walk(section.children);
    }
  };
  walk(paper.sections);
  return out;
}

export function paragraphCount(paper: Paper): number {
  return allBlocks(paper).filter(({ block }) => block.kind === 'paragraph').length;
}
