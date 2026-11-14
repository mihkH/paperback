import type { Block, Section } from '../model';
import type { CaptionHit, PdfPageText, PdfTextItem } from './types';

/** A run of text on one baseline within one column. */
type Line = {
  page: number;
  text: string;
  x: number;
  xEnd: number;
  y: number;
  top: number;
  fontSize: number;
  bold: boolean;
  /** Reading-order stream (a column or full-width band on one page). */
  stream: number;
  /** Left edge of the line's stream, for first-line indent detection. */
  colLeft: number;
};

type Heading = { level: 1 | 2 | 3; structural: boolean };
type ParaDraft = Line[];
type SectionDraft = { heading: string; level: 1 | 2 | 3; paras: ParaDraft[]; children: SectionDraft[] };

const MARGIN = 0.08;
const BASELINE_TOLERANCE = 2;
const HEADING_SIZE_RATIO = 1.15;
const NUMBERED = /^(\d+(\.\d+)*|[IVX]+)\.?\s+[A-Z]/;
const KNOWN_NAMES =
  /^(abstract|introduction|background|methods|materials and methods|results|discussion|conclusions?|references|acknowledge?ments)[:.]?$/i;
const CAPTION = /^(Figure|Fig\.?|Table)\s*(\d+)/i;

const median = (xs: number[]): number => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const isBlank = (it: PdfTextItem) => !it.str.trim();

function makeLine(page: number, items: PdfTextItem[]): Omit<Line, 'stream' | 'colLeft'> {
  let text = '';
  let prevEnd = -Infinity;
  for (const it of items) {
    if (text && !/\s$/.test(text) && !/^\s/.test(it.str) && it.x - prevEnd > it.fontSize * 0.15) text += ' ';
    text += it.str;
    prevEnd = it.x + it.w;
  }
  const dominant = items.reduce((a, b) => (b.str.length > a.str.length ? b : a));
  return {
    page,
    // Control characters are unmapped glyphs from the PDF's fonts: not text, and not speakable.
    text: text.replace(/\p{Cc}/gu, '').replace(/\s+/g, ' ').trim(),
    x: Math.min(...items.map((i) => i.x)),
    xEnd: Math.max(...items.map((i) => i.x + i.w)),
    y: largest(items).y,
    top: Math.max(...items.map((i) => i.y + i.h)),
    fontSize: dominant.fontSize,
    bold: items.every((i) => i.bold),
  };
}

const LINE_NUMBER = /^\d{1,4}$/;
const GUTTER = 0.2;
const MIN_GUTTER_NUMBERS = 5;

/**
 * Line numbers printed in the side margin (common in preprints): bare numbers stacked in one
 * column near the page edge that count upward down the page. They are not text, and left in
 * place they would make every real line look indented.
 */
function lineNumberItems(page: PdfPageText): Set<PdfTextItem> {
  const candidates = page.items.filter(
    (i) =>
      LINE_NUMBER.test(i.str.trim()) &&
      (i.x + i.w < page.width * GUTTER || i.x > page.width * (1 - GUTTER)),
  );
  const out = new Set<PdfTextItem>();
  // Numbers align on their left edge or (right-aligned) their right edge.
  for (const edge of [(i: PdfTextItem) => i.x, (i: PdfTextItem) => i.x + i.w]) {
    const groups = new Map<number, PdfTextItem[]>();
    for (const it of candidates) {
      const key = Math.round(edge(it) / 3);
      groups.set(key, [...(groups.get(key) ?? []), it]);
    }
    for (const group of groups.values()) {
      if (group.length < MIN_GUTTER_NUMBERS) continue;
      const values = [...group].sort((a, b) => b.y - a.y).map((i) => Number(i.str.trim()));
      let rising = 0;
      for (let k = 1; k < values.length; k++) if (values[k] > values[k - 1]) rising++;
      if (rising >= 0.8 * (values.length - 1)) group.forEach((i) => out.add(i));
    }
  }
  return out;
}

const largest = (items: PdfTextItem[]) => items.reduce((a, b) => (b.fontSize > a.fontSize ? b : a));

/**
 * On the row's baseline (±2), or a smaller-font superscript/subscript raised or lowered by up to
 * half the larger font size. Left on a row of its own, "1st" or "R²" would break the paragraph.
 */
function sameRow(row: PdfTextItem[], it: PdfTextItem): boolean {
  const ref = largest(row);
  const dy = Math.abs(ref.y - it.y);
  if (dy <= BASELINE_TOLERANCE) return true;
  const big = Math.max(ref.fontSize, it.fontSize);
  const small = Math.min(ref.fontSize, it.fontSize);
  return small <= 0.85 * big && dy <= 0.5 * big;
}

/** Items on the same row (see `sameRow`), split where a horizontal gap is wider than 1.5em. */
function pageLines(page: PdfPageText): Omit<Line, 'stream' | 'colLeft'>[] {
  const lineNumbers = lineNumberItems(page);
  const items = page.items
    .filter((i) => !isBlank(i) && !lineNumbers.has(i))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PdfTextItem[][] = [];
  for (const it of items) {
    const row = rows[rows.length - 1];
    if (row && sameRow(row, it)) row.push(it);
    else rows.push([it]);
  }
  const out: Omit<Line, 'stream' | 'colLeft'>[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let segment: PdfTextItem[] = [];
    for (const it of row) {
      const prev = segment[segment.length - 1];
      if (prev && it.x - (prev.x + prev.w) > 1.5 * Math.max(prev.fontSize, it.fontSize)) {
        out.push(makeLine(page.pageNumber, segment));
        segment = [];
      }
      segment.push(it);
    }
    if (segment.length) out.push(makeLine(page.pageNumber, segment));
  }
  return out;
}

const inMargin = (line: { y: number }, page: PdfPageText) =>
  line.y > page.height * (1 - MARGIN) || line.y < page.height * MARGIN;

const marginKey = (text: string) => text.replace(/\d/g, '#');

/** Split a page's lines into reading-order streams: full-width bands, and left-then-right columns. */
function orderPage(lines: Omit<Line, 'stream' | 'colLeft'>[], width: number): Omit<Line, 'stream' | 'colLeft'>[][] {
  const byY = [...lines].sort((a, b) => b.y - a.y || a.x - b.x);
  const mid = width * 0.5;
  const spans = (l: { x: number; xEnd: number }) => l.x < mid && l.xEnd > mid;
  const isRight = (l: { x: number }) => l.x > width * 0.45;
  const n = byY.length;
  // Judge the columns by the lines that sit in one: a long full-width caption or title
  // under a figure must not hide that the rest of the page is two columns.
  const inColumn = byY.filter((l) => !spans(l));
  const rightCount = inColumn.filter(isRight).length;
  const twoColumns =
    n > 0 &&
    inColumn.length >= 0.5 * n &&
    rightCount >= 0.3 * inColumn.length &&
    inColumn.length - rightCount >= 0.3 * inColumn.length;
  if (!twoColumns) return n ? [byY] : [];

  const streams: Omit<Line, 'stream' | 'colLeft'>[][] = [];
  let band: typeof byY = [];
  let left: typeof byY = [];
  let right: typeof byY = [];
  const flushColumns = () => {
    if (left.length) streams.push(left);
    if (right.length) streams.push(right);
    left = [];
    right = [];
  };
  for (const l of byY) {
    if (spans(l)) {
      flushColumns();
      band.push(l);
    } else {
      if (band.length) streams.push(band);
      band = [];
      (isRight(l) ? right : left).push(l);
    }
  }
  if (band.length) streams.push(band);
  flushColumns();
  return streams;
}

function readingOrder(pages: PdfPageText[]): Line[] {
  const perPage = pages.map((p) => pageLines(p));

  if (pages.length >= 2) {
    const seen = new Map<string, Set<number>>();
    perPage.forEach((lines, i) => {
      for (const l of lines) {
        if (!inMargin(l, pages[i])) continue;
        const key = marginKey(l.text);
        if (!seen.has(key)) seen.set(key, new Set());
        seen.get(key)!.add(i);
      }
    });
    // "Repeated" needs at least two pages, so a one-off line on a two-page paper survives. Under
    // half the pages, because odd and even pages often carry different running headers.
    const needed = Math.max(2, Math.ceil(pages.length * 0.3));
    perPage.forEach((lines, i) => {
      perPage[i] = lines.filter((l) => !(inMargin(l, pages[i]) && seen.get(marginKey(l.text))!.size >= needed));
    });
  }

  const out: Line[] = [];
  let stream = 0;
  perPage.forEach((lines, i) => {
    for (const s of orderPage(lines, pages[i].width)) {
      const colLeft = Math.min(...s.map((l) => l.x));
      for (const l of s) out.push({ ...l, stream, colLeft });
      stream++;
    }
  });
  return out;
}

const REFERENCES_HEADING = /^((\d+|[IVX]+)\.?\s+)?(references|bibliography|literature cited|works cited)[:.]?$/i;

/**
 * The font size most of the text is set in, by character count. A reference list is left out:
 * in a long review it is often longer than the body, and set smaller, and taking its size as the
 * body size would make every body line look like a heading.
 */
function bodyFontSize(lines: Line[]): number {
  const refsAt = lines.findIndex((l) => REFERENCES_HEADING.test(l.text));
  const counted = refsAt > 0 ? lines.slice(0, refsAt) : lines;
  const counts = new Map<number, number>();
  for (const l of counted) {
    const size = Math.round(l.fontSize * 10) / 10;
    counts.set(size, (counts.get(size) ?? 0) + l.text.length);
  }
  let best = 0;
  let bestCount = 0;
  for (const [size, count] of counts) if (count > bestCount) [best, bestCount] = [size, count];
  return best;
}

function classify(line: Line, body: number): Heading | null {
  const text = line.text;
  if (CAPTION.test(text)) return null;
  const numbered = NUMBERED.exec(text);
  if (numbered && text.length < 80) {
    const depth = /^\d/.test(numbered[1]) ? numbered[1].split('.').length : 1;
    return { level: Math.min(3, depth) as 1 | 2 | 3, structural: true };
  }
  if (KNOWN_NAMES.test(text)) return { level: 1, structural: true };
  if ((line.fontSize >= body * HEADING_SIZE_RATIO || line.bold) && text.length < 120 && !text.endsWith('.'))
    return { level: 1, structural: false };
  return null;
}

function joinLines(lines: Line[]): string {
  let out = '';
  for (const { text } of lines) {
    if (!out) out = text;
    else if (/\p{L}-$/u.test(out)) out = /^\p{Ll}/u.test(text) ? out.slice(0, -1) + text : out + text;
    else out += ' ' + text;
  }
  return out;
}

function splitAuthors(text: string): string[] {
  return text
    .split(/,|;|&|\band\b/)
    .map((s) => s.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').trim())
    .filter(Boolean);
}

/** Title = largest-font lines on page 1 above the first heading; authors = the lines after it, before "Abstract". */
function titleAndAuthors(lines: Line[], pages: PdfPageText[], body: number) {
  const skip = new Set<Line>();
  const firstPage = lines.filter((l) => l.page === pages[0]?.pageNumber);
  const firstHeading = firstPage.findIndex((l) => classify(l, body)?.structural);
  const pre = firstHeading < 0 ? firstPage : firstPage.slice(0, firstHeading);
  const maxSize = Math.max(0, ...pre.map((l) => l.fontSize));
  if (!pre.length || maxSize < body * HEADING_SIZE_RATIO) return { title: '', authors: [], skip };

  const isTitle = (l: Line) => l.fontSize >= maxSize - 0.5;
  const start = pre.findIndex(isTitle);
  let end = start;
  while (end + 1 < pre.length && isTitle(pre[end + 1])) end++;
  const titleLines = pre.slice(start, end + 1);
  titleLines.forEach((l) => skip.add(l));

  const authors: string[] = [];
  const abstractAt = firstPage.findIndex((l) => /^abstract\b/i.test(l.text));
  const titleEnd = firstPage.indexOf(titleLines[titleLines.length - 1]);
  if (abstractAt > titleEnd + 1) {
    const candidates = firstPage.slice(titleEnd + 1, abstractAt);
    const size = candidates[0].fontSize;
    for (const l of candidates) {
      if (Math.abs(l.fontSize - size) > 0.5) break;
      skip.add(l);
      authors.push(...splitAuthors(l.text));
    }
  }
  return { title: joinLines(titleLines), authors, skip };
}

function bbox(lines: Line[]) {
  const onPage = lines.filter((l) => l.page === lines[0].page);
  const x = Math.min(...onPage.map((l) => l.x));
  const y = Math.min(...onPage.map((l) => l.y));
  return {
    x,
    y,
    w: Math.max(...onPage.map((l) => l.xEnd)) - x,
    h: Math.max(...onPage.map((l) => l.top)) - y,
  };
}

const isCaption = (p: ParaDraft) => CAPTION.test(p[0].text);
const SENTENCE_END = /[.!?:]["'”’)\]]?$/;

/**
 * A figure or table placed mid-paragraph (often at the top of the next page) cuts the paragraph
 * in two. When the text before the caption(s) stops mid-sentence and the text after them goes on
 * in lowercase, the halves are one paragraph: join them and let the caption(s) follow it.
 */
function rejoinAcrossCaptions(paras: ParaDraft[]): ParaDraft[] {
  const out: ParaDraft[] = [];
  for (const p of paras) {
    let k = out.length - 1;
    while (k >= 0 && isCaption(out[k])) k--;
    const before = out[k];
    const interrupted =
      !isCaption(p) &&
      k >= 0 &&
      k < out.length - 1 &&
      !SENTENCE_END.test(before[before.length - 1].text) &&
      /^\p{Ll}/u.test(p[0].text);
    if (interrupted) before.push(...p);
    else out.push(p);
  }
  return out;
}

export function layoutToDocument(pages: PdfPageText[]): {
  title: string;
  authors: string[];
  sections: Section[];
  captions: CaptionHit[];
} {
  const lines = readingOrder(pages);
  const body = bodyFontSize(lines);
  const charWidth = median(
    pages.flatMap((p) => p.items.filter((i) => !isBlank(i)).map((i) => i.w / i.str.length)),
  );
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const gap = lines[i - 1].y - lines[i].y;
    if (lines[i - 1].stream === lines[i].stream && gap > 0) gaps.push(gap);
  }
  const spacing = median(gaps) || body * 1.2;
  const { title, authors, skip } = titleAndAuthors(lines, pages, body);

  const roots: SectionDraft[] = [];
  const preface: ParaDraft[] = [];
  const stack: SectionDraft[] = [];
  let current: SectionDraft | null = null;
  let para: ParaDraft | null = null;
  let lastHeading: Line | null = null;

  for (const line of lines) {
    if (skip.has(line)) continue;
    const heading = classify(line, body);
    if (heading) {
      para = null;
      // A large/bold heading wrapped onto a second line continues the same heading.
      if (
        current &&
        lastHeading &&
        !heading.structural &&
        !current.paras.length &&
        !current.children.length &&
        lastHeading.stream === line.stream &&
        lastHeading.y - line.y <= 1.5 * line.fontSize &&
        lastHeading.bold === line.bold &&
        Math.abs(lastHeading.fontSize - line.fontSize) <= 0.5 &&
        !classify(lastHeading, body)!.structural
      ) {
        current.heading += ' ' + line.text;
        lastHeading = line;
        continue;
      }
      while (stack.length && stack[stack.length - 1].level >= heading.level) stack.pop();
      const parent = stack[stack.length - 1];
      const draft: SectionDraft = { heading: line.text, level: heading.level, paras: [], children: [] };
      (parent ? parent.children : roots).push(draft);
      stack.push(draft);
      current = draft;
      lastHeading = line;
      continue;
    }
    lastHeading = null;
    const prev = para?.[para.length - 1];
    const startsNew =
      !prev ||
      CAPTION.test(line.text) ||
      (prev.stream === line.stream && prev.y - line.y > 1.5 * spacing) ||
      // A first-line indent: further right than the line above it (or, at the top of a column,
      // than the column's edge). Not the stream's edge alone, or an indented block such as an
      // abstract would start a paragraph on every line.
      line.x - (prev.stream === line.stream ? prev.x : line.colLeft) > 1.5 * charWidth;
    if (startsNew) {
      para = [];
      (current ? current.paras : preface).push(para);
    }
    para!.push(line);
  }

  if (preface.length || !roots.length)
    roots.unshift({ heading: 'Article', level: 1, paras: preface, children: [] });

  const captions: CaptionHit[] = [];
  let index = 0;
  const build = (d: SectionDraft): Section => {
    const i = index++;
    const blocks = rejoinAcrossCaptions(d.paras).map((p, j): Block => {
      const id = `s${i}-b${j}`;
      const text = joinLines(p);
      const cap = CAPTION.exec(text);
      if (!cap) return { kind: 'paragraph', id, text };
      const kind = cap[1].toLowerCase() === 'table' ? 'table' : 'figure';
      const label = `${kind === 'table' ? 'Table' : 'Figure'} ${cap[2]}`;
      captions.push({ kind, blockId: id, label, caption: text, pageNumber: p[0].page, bbox: bbox(p), sectionIndex: i, blockIndex: j });
      return { kind, id, label, caption: text, image: { type: 'blob', key: `img:__PAPER__:${id}` } };
    });
    const section: Section = { id: `s${i}`, heading: d.heading, level: d.level, blocks };
    if (d.children.length) section.children = d.children.map(build);
    return section;
  };

  return { title, authors, sections: roots.map(build), captions };
}
