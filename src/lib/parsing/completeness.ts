import type { Completeness, Section } from './model';
import { isBackMatter } from './speechText';

const NUMBERING = /^(?:\d+(?:\.\d+)*\.?|[IVXLC]+\.|[A-Z]\.)\s*/;

export function isAbstractHeading(heading: string): boolean {
  return /^abstract$/i.test(heading.trim().replace(NUMBERING, '').replace(/[.:]+$/, '').trim());
}

export function assessCompleteness(sections: Section[]): Completeness {
  let chars = 0;
  let counted = 0;
  const walk = (list: Section[]) => {
    for (const s of list) {
      if (!isAbstractHeading(s.heading) && !isBackMatter(s.heading)) {
        const n = s.blocks.reduce((sum, b) => sum + (b.kind === 'paragraph' ? b.text.length : 0), 0);
        if (n > 0) counted += 1;
        chars += n;
      }
      if (s.children) walk(s.children);
    }
  };
  walk(sections);
  // Several body sections with 3000+ chars, or one long body (single "Article" pages,
  // uniform-font PDFs) with 6000+ chars.
  if ((chars >= 3000 && counted >= 2) || chars >= 6000) return 'full';
  if (chars < 1500) return 'abstract-only';
  return 'partial';
}
