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
  if (chars >= 3000 && counted >= 2) return 'full';
  if (chars < 1500) return 'abstract-only';
  return 'partial';
}
