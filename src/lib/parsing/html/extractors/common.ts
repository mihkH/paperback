import { assessCompleteness } from '../../completeness';
import type { ParsedDoc } from '../../model';
import { extractMetadata } from '../metadata';
import { buildSections, type Draft } from '../sections';
import type { Extractor } from '../types';

/** Publisher UI text that must never be read aloud. */
export const UI_CHROME = [
  'Download PDF',
  'Open in new tab',
  'View Large Image',
  'Download figure',
  'PowerPoint slide',
  'Download PowerPoint',
  'Open in figure viewer',
  'Download high-res image',
  'Full size image',
  'Full size table',
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const CHROME_RE = new RegExp(UI_CHROME.map(escapeRe).join('|'), 'i');

export function hostIs(url: URL, ...domains: string[]): boolean {
  const host = url.hostname.toLowerCase();
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
}

export type SiteSpec = {
  name: string;
  matches(url: URL, doc: Document): boolean;
  /** The article body container, or null when the page is not an article. */
  root(doc: Document): Element | null;
  /** Elements that open a nested section (their first heading names it). */
  isSection(el: Element): boolean;
  /** Elements treated as one paragraph (text only). Defaults to `p`. */
  paragraph?: string;
  /** Figure and table containers; their captions come from `caption`. */
  figure: string;
  caption: string;
  /** Whether a bare `<table>` outside a figure container is a real table. */
  bareTables?: boolean;
  /** Elements to ignore entirely (recommendations, keyword lists, ...). */
  skip?: string;
};

const SKIP_TAGS = new Set(['nav', 'aside', 'header', 'footer', 'button', 'form', 'script', 'style', 'noscript']);
const HEADING = /^h[1-6]$/;
const ANY_HEADING = 'h1,h2,h3,h4,h5,h6';

const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** Text of an element without links/buttons that are publisher UI, and with math as its alt text. */
function cleanText(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll('a, button').forEach((a) => {
    if (CHROME_RE.test(a.textContent ?? '')) a.remove();
  });
  clone.querySelectorAll('math').forEach((m) => {
    m.replaceWith(el.ownerDocument.createTextNode(m.getAttribute('alttext') ?? m.textContent ?? ''));
  });
  return norm(clone.textContent);
}

function outermost(els: Element[]): Element[] {
  return els.filter((e) => !els.some((o) => o !== e && o.contains(e)));
}

function figureNode(el: Element, spec: SiteSpec): Element | null {
  const doc = el.ownerDocument;
  const caption = outermost([...el.querySelectorAll(spec.caption)])
    .map(cleanText)
    .filter(Boolean)
    .join(' ');
  const table = el.querySelector('table');
  const img = el.querySelector('img');
  if (!table && !img && !caption) return null;
  const figure = doc.createElement('figure');
  const figcaption = doc.createElement('figcaption');
  figcaption.textContent = caption;
  figure.appendChild(figcaption);
  if (table) figure.appendChild(table.cloneNode(true));
  else if (img) figure.appendChild(img.cloneNode(true));
  return figure;
}

/** Block-level nodes for one element, or null when the walker should look inside it. */
function toNodes(el: Element, spec: SiteSpec): Element[] | null {
  if (el.matches(spec.figure)) {
    const node = figureNode(el, spec);
    return node ? [node] : [];
  }
  if (el.matches(spec.paragraph ?? 'p')) {
    const text = cleanText(el);
    if (!text || CHROME_RE.test(text)) return [];
    const p = el.ownerDocument.createElement('p');
    p.textContent = text;
    return [p];
  }
  if (el.tagName.toLowerCase() === 'table') return spec.bareTables === false ? [] : [el];
  return null;
}

function walkInto(container: Element, draft: Draft, own: Element | null, spec: SiteSpec): void {
  const stack: { rank: number; draft: Draft }[] = [];
  const target = () => (stack.length ? stack[stack.length - 1].draft : draft);
  const open = (parent: Draft, heading: string): Draft => {
    const d: Draft = { heading, depth: Math.min(3, parent.depth + 1), nodes: [], children: [] };
    parent.children.push(d);
    return d;
  };

  const visit = (parent: Element): void => {
    for (const child of [...parent.children]) {
      if (child === own) continue;
      const tag = child.tagName.toLowerCase();
      if (SKIP_TAGS.has(tag) || (spec.skip && child.matches(spec.skip))) continue;

      if (HEADING.test(tag)) {
        const rank = Number(tag[1]);
        const text = norm(child.textContent);
        if (rank === 1 || !text) continue; // page title, not a section
        while (stack.length && stack[stack.length - 1].rank >= rank) stack.pop();
        stack.push({ rank, draft: open(target(), text) });
        continue;
      }

      const nodes = toNodes(child, spec);
      if (nodes) {
        target().nodes.push(...nodes);
      } else if (spec.isSection(child)) {
        const h = child.querySelector(ANY_HEADING);
        const text = h ? norm(h.textContent) : '';
        if (!text) {
          visit(child); // untitled wrapper: its content belongs to the enclosing section
        } else {
          walkInto(child, open(target(), text), h, spec);
        }
      } else {
        visit(child);
      }
    }
  };
  visit(container);
}

export function makeExtractor(spec: SiteSpec): Extractor {
  return {
    name: spec.name,
    matches: spec.matches,
    extract(doc, baseUrl) {
      const root = spec.root(doc);
      if (!root) return null;
      // A virtual root: its children are the top-level sections; loose content is page chrome.
      const top: Draft = { heading: '', depth: 0, nodes: [], children: [] };
      walkInto(root, top, null, spec);
      if (top.children.length === 0) return null;

      const meta = extractMetadata(doc, baseUrl);
      const sections = buildSections(top.children, baseUrl);
      const parsed: ParsedDoc = {
        sourceType: 'html',
        title: meta.title ?? 'Untitled',
        authors: meta.authors,
        completeness: assessCompleteness(sections),
        sections,
      };
      if (meta.journal) parsed.journal = meta.journal;
      if (meta.published) parsed.published = meta.published;
      if (meta.doi) parsed.doi = meta.doi;
      if (meta.pdfUrl) parsed.pdfUrl = meta.pdfUrl;
      return parsed;
    },
  };
}

/** True when the element has a heading as a direct child (so it names its own section). */
export function hasOwnHeading(el: Element): boolean {
  return [...el.children].some((c) => HEADING.test(c.tagName.toLowerCase()));
}
