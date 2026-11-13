import type { Block } from '../model';
import { resolveUrl } from './metadata';

const ALLOWED_TAGS = new Set([
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'caption', 'sup', 'sub', 'b', 'i', 'em', 'strong',
]);
const ALLOWED_ATTRS = new Set(['colspan', 'rowspan']);

const normalise = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

function sanitiseInto(src: Node, dest: Node, doc: Document): void {
  for (const child of [...src.childNodes]) {
    if (child.nodeType === 3) {
      dest.appendChild(doc.createTextNode(child.textContent ?? ''));
    } else if (child.nodeType === 1) {
      const el = child as Element;
      const tag = el.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style') continue;
      if (ALLOWED_TAGS.has(tag)) {
        const copy = doc.createElement(tag);
        for (const attr of ALLOWED_ATTRS) {
          const v = el.getAttribute(attr);
          if (v !== null && /^\d+$/.test(v)) copy.setAttribute(attr, v);
        }
        sanitiseInto(el, copy, doc);
        dest.appendChild(copy);
      } else {
        sanitiseInto(el, dest, doc); // keep text, drop the element
      }
    }
  }
}

function sanitiseTable(table: Element): string {
  const doc = table.ownerDocument;
  const wrapper = doc.createElement('div');
  wrapper.appendChild(table.cloneNode(true));
  const holder = doc.createElement('div');
  sanitiseInto(wrapper, holder, doc);
  return holder.innerHTML;
}

function pickSrc(img: Element, baseUrl: string): string | undefined {
  const candidates: { url: string; score: number }[] = [];
  const srcset = img.getAttribute('srcset') ?? img.getAttribute('data-srcset');
  if (srcset) {
    for (const part of srcset.split(',')) {
      const [url, desc] = part.trim().split(/\s+/);
      if (!url) continue;
      const m = desc ? /^([\d.]+)([wx])$/.exec(desc) : null;
      // w descriptors outrank x descriptors; no descriptor counts as 1x
      const score = m ? (m[2] === 'w' ? 1e6 : 0) + parseFloat(m[1]) : 0;
      candidates.push({ url, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const ordered = [
    ...candidates.map((c) => c.url),
    img.getAttribute('data-src'),
    img.getAttribute('data-lazy-src'),
    img.getAttribute('src'),
  ];
  for (const raw of ordered) {
    if (!raw || raw.trim().toLowerCase().startsWith('data:')) continue;
    const abs = resolveUrl(raw.trim(), baseUrl);
    if (abs) return abs;
  }
  return undefined;
}

function labelFrom(caption: string, kind: 'figure' | 'table'): string | undefined {
  const re = kind === 'figure' ? /^(?:Figure|Fig\.?)\s*\d+[A-Za-z]?/i : /^Table\s*\d+[A-Za-z]?/i;
  return re.exec(caption)?.[0];
}

const REFERENCE_ONLY = /^(?:fig(?:ure)?s?\.?|tables?)\s*\d/i;

export function blocksFromElements(nodes: Element[], baseUrl: string, sectionIndex: number): Block[] {
  const blocks: Block[] = [];
  const nextId = () => `s${sectionIndex}-b${blocks.length}`;

  for (const el of nodes) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'p') {
      const text = normalise(el.textContent);
      if (!text) continue;
      if (text.length < 20 && REFERENCE_ONLY.test(text)) continue;
      blocks.push({ kind: 'paragraph', id: nextId(), text });
    } else if (tag === 'table' || tag === 'figure') {
      const caption = normalise(el.querySelector(tag === 'table' ? 'caption' : 'figcaption')?.textContent);
      const table = tag === 'table' ? el : el.querySelector('table');
      if (table) {
        const label = labelFrom(caption, 'table');
        blocks.push({
          kind: 'table',
          id: nextId(),
          ...(label ? { label } : {}),
          caption,
          html: sanitiseTable(table),
        });
        continue;
      }
      const img = el.querySelector('img');
      const src = img ? pickSrc(img, baseUrl) : undefined;
      if (src) {
        const label = labelFrom(caption, 'figure');
        blocks.push({
          kind: 'figure',
          id: nextId(),
          ...(label ? { label } : {}),
          caption,
          image: { type: 'remote', url: src },
        });
      } else if (caption) {
        blocks.push({ kind: 'paragraph', id: nextId(), text: caption });
      }
    }
  }
  return blocks;
}
