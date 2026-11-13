import { Readability } from '@mozilla/readability';
import { assessCompleteness } from '../completeness';
import type { ParsedDoc, Section } from '../model';
import { blocksFromElements } from './blocks';
import { extractMetadata } from './metadata';
import type { Extractor } from './types';

type Draft = { heading: string; depth: number; nodes: Element[]; children: Draft[] };

const HEADING = /^h[1-4]$/;
const BLOCK_TAGS = new Set(['p', 'figure', 'table']);

const norm80 = (t: string | null | undefined) =>
  (t ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);

const markedAbstract = (el: Element | null) => {
  for (let e = el; e && e !== e.ownerDocument.body; e = e.parentElement) {
    if (/abstract/i.test(e.getAttribute('class') ?? '') || /abstract/i.test(e.id)) return true;
  }
  return false;
};

/** True only when the preface content itself is marked as the abstract. */
function isAbstractPreface(doc: Document, preface: Element[]): boolean {
  const first = preface.find((el) => el.tagName.toLowerCase() === 'p' && (el.textContent ?? '').trim());
  const key = norm80(first?.textContent);
  if (!key) return false;
  const metaText = [...doc.querySelectorAll('meta')]
    .filter((m) => /^(citation_abstract|dc\.description)$/i.test(m.getAttribute('name') ?? ''))
    .map((m) => norm80(m.getAttribute('content')));
  if (metaText.includes(key)) return true;
  return [...doc.querySelectorAll('p')].some((p) => norm80(p.textContent) === key && markedAbstract(p));
}

function contentRoot(doc: Document, baseUrl: string): Element {
  const clone = doc.cloneNode(true) as Document;
  // Readability resolves relative URLs against the document base; point it at the page URL.
  clone.querySelectorAll('base').forEach((b) => b.remove());
  const base = clone.createElement('base');
  base.setAttribute('href', baseUrl);
  clone.head.prepend(base);
  let root: Element | null = null;
  try {
    const article = new Readability(clone).parse();
    if (article?.content) {
      root = new DOMParser().parseFromString(article.content, 'text/html').body;
    }
  } catch {
    root = null;
  }
  return root ?? doc.body;
}

/** Flatten the content into headings and block-level nodes, in document order. */
function flatten(root: Element, out: Element[] = []): Element[] {
  for (const child of [...root.children]) {
    const tag = child.tagName.toLowerCase();
    if (HEADING.test(tag) || BLOCK_TAGS.has(tag)) out.push(child);
    else flatten(child, out);
  }
  return out;
}

export const genericExtractor: Extractor = {
  name: 'generic',
  matches: () => true,
  extract(doc, baseUrl) {
    const meta = extractMetadata(doc, baseUrl);
    const flat = flatten(contentRoot(doc, baseUrl));
    const headings = flat.filter((el) => HEADING.test(el.tagName.toLowerCase()));

    const roots: Draft[] = [];
    const preface: Element[] = [];

    if (headings.length === 0) {
      roots.push({ heading: 'Article', depth: 1, nodes: flat, children: [] });
    } else {
      const hasH2 = flat.some((el) => el.tagName.toLowerCase() === 'h2');
      const base = hasH2 ? 2 : 3;
      const stack: Draft[] = [];
      let current: Draft | null = null;
      for (const el of flat) {
        const tag = el.tagName.toLowerCase();
        if (!HEADING.test(tag)) {
          (current ? current.nodes : preface).push(el);
          continue;
        }
        const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (!text) continue;
        if (tag === 'h1' && text === meta.title) continue; // the page title, not a section
        const wanted = tag === 'h1' ? 1 : Math.min(3, Math.max(1, Number(tag[1]) - base + 1));
        while (stack.length && stack[stack.length - 1].depth >= wanted) stack.pop();
        const parent = stack[stack.length - 1];
        const draft: Draft = {
          heading: text,
          depth: Math.min(3, parent ? parent.depth + 1 : 1),
          nodes: [],
          children: [],
        };
        (parent ? parent.children : roots).push(draft);
        stack.push(draft);
        current = draft;
      }
    }

    if (preface.some((el) => (el.textContent ?? '').trim())) {
      roots.unshift({
        heading: isAbstractPreface(doc, preface) ? 'Abstract' : 'Article',
        depth: 1,
        nodes: preface,
        children: [],
      });
    }

    // Number depth-first in final order, then build blocks with the owning index.
    let index = 0;
    const build = (d: Draft): Section => {
      const i = index++;
      const section: Section = {
        id: `s${i}`,
        heading: d.heading,
        level: d.depth as 1 | 2 | 3,
        blocks: blocksFromElements(d.nodes, baseUrl, i),
      };
      if (d.children.length) section.children = d.children.map(build);
      return section;
    };
    const sections = roots.map(build);

    const doc2: ParsedDoc = {
      sourceType: 'html',
      title: meta.title ?? 'Untitled',
      authors: meta.authors,
      completeness: assessCompleteness(sections),
      sections,
    };
    if (meta.journal) doc2.journal = meta.journal;
    if (meta.published) doc2.published = meta.published;
    if (meta.doi) doc2.doi = meta.doi;
    if (meta.pdfUrl) doc2.pdfUrl = meta.pdfUrl;
    return doc2;
  },
};
