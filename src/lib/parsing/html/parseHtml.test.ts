import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseHtml } from './parseHtml';
import { blocksFromElements } from './blocks';
import type { Extractor } from './types';

const fixture = (name: string) =>
  readFileSync(resolve(process.cwd(), 'src/test/fixtures/html', name), 'utf8');
const BASE = 'https://example.org/articles/1';

describe('parseHtml (generic)', () => {
  it('parses a structured article', () => {
    const doc = parseHtml(fixture('generic-article.html'), BASE);
    expect(doc.title).toBe('Synthetic Study of Cell Response');
    expect(doc.authors).toEqual(['Ada Example', 'Ben Sample']);
    expect(doc.sections.map((s) => s.heading)).toEqual([
      'Abstract',
      'Introduction',
      'Results',
      'References',
    ]);
    expect(doc.sections.map((s) => s.id)).toEqual(['s0', 's1', 's2', 's3']);
    const results = doc.sections[2];
    expect(results.blocks[0].id).toBe('s2-b0');
    const figures = results.blocks.filter((b) => b.kind === 'figure');
    expect(figures).toHaveLength(1);
    const fig = figures[0];
    if (fig.kind !== 'figure') throw new Error('unreachable');
    expect(fig.image).toEqual({ type: 'remote', url: 'https://example.org/img/fig1-1200.png' });
    expect(fig.label).toBe('Figure 1');
    const tables = results.blocks.filter((b) => b.kind === 'table');
    expect(tables).toHaveLength(1);
    const html = tables[0].kind === 'table' ? (tables[0].html ?? '') : '';
    expect(html).toContain('<table');
    expect(html).toContain('colspan="2"');
    expect(html).not.toMatch(/<script|onclick|style=/i);
  });

  it('does not call the preface Abstract because of an unrelated nav class', () => {
    const html = fixture('generic-article.html')
      .replace('<div class="abstract">', '<div>')
      .replace('<article>', '<nav class="abstract-link"><a href="#">Jump to abstract</a></nav><article>');
    const doc = parseHtml(html, BASE);
    expect(doc.sections[0].heading).toBe('Article');
  });

  it('labels the preface Abstract when it matches citation_abstract meta', () => {
    const html = fixture('generic-article.html')
      .replace('<div class="abstract">', '<div>')
      .replace('</head>', '<meta name="citation_abstract" content="This synthetic abstract summarises a study of cell response in a few plain sentences, and it is long enough"></head>');
    expect(parseHtml(html, BASE).sections[0].heading).toBe('Abstract');
  });

  it('matches citation_abstract despite whitespace differences', () => {
    const html = fixture('generic-article.html')
      .replace('<div class="abstract"><p>This synthetic abstract summarises', '<div><p>This  synthetic\nabstract   summarises')
      .replace('</head>', '<meta name="citation_abstract" content="This synthetic abstract summarises a study of cell response in a few plain sentences, and it is long enough"></head>');
    expect(parseHtml(html, BASE).sections[0].heading).toBe('Abstract');
  });

  it('puts a headingless page into one Article section', () => {
    const doc = parseHtml(fixture('no-headings.html'), BASE);
    expect(doc.sections).toHaveLength(1);
    expect(doc.sections[0].heading).toBe('Article');
    expect(doc.sections[0].blocks.filter((b) => b.kind === 'paragraph').length).toBeGreaterThanOrEqual(3);
  });

  it('flags abstract-only pages and resolves the PDF url', () => {
    const doc = parseHtml(fixture('abstract-only.html'), BASE);
    expect(doc.completeness).toBe('abstract-only');
    expect(doc.pdfUrl).toBe('https://example.org/pdf/paper.pdf');
  });

  it('uses a matching extractor before the generic parser', () => {
    const ex: Extractor = {
      name: 'fake',
      matches: (url) => url.hostname === 'example.org',
      extract: () => ({
        sourceType: 'html',
        title: 'From extractor',
        authors: [],
        completeness: 'full',
        sections: [],
      }),
    };
    expect(parseHtml(fixture('no-headings.html'), BASE, [ex]).title).toBe('From extractor');
  });

  it('falls through when an extractor returns null', () => {
    const ex: Extractor = { name: 'none', matches: () => true, extract: () => null };
    expect(parseHtml(fixture('no-headings.html'), BASE, [ex]).sections[0].heading).toBe('Article');
  });
});

describe('blocksFromElements', () => {
  const els = (html: string) => {
    const d = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    return [...d.body.children];
  };

  it('turns an unresolvable figure into a paragraph of its caption', () => {
    const blocks = blocksFromElements(
      els('<figure><img src="data:image/gif;base64,AAAA"><figcaption>Figure 2. A thing that is described.</figcaption></figure>'),
      BASE,
      4,
    );
    expect(blocks).toEqual([
      { kind: 'paragraph', id: 's4-b0', text: 'Figure 2. A thing that is described.' },
    ]);
  });

  it('prefers a real lazy-load source over a data placeholder', () => {
    const [b] = blocksFromElements(
      els('<figure><img src="data:image/gif;base64,AAAA" data-src="/real.png"><figcaption>Fig. 3: Cap</figcaption></figure>'),
      BASE,
      0,
    );
    expect(b).toMatchObject({ kind: 'figure', label: 'Fig. 3', image: { url: 'https://example.org/real.png' } });
  });

  it('uses x descriptors when there are no w descriptors', () => {
    const [b] = blocksFromElements(
      els('<figure><img src="/a.png" srcset="/a1.png 1x, /a2.png 2x"><figcaption>c</figcaption></figure>'),
      BASE,
      0,
    );
    expect(b).toMatchObject({ image: { url: 'https://example.org/a2.png' } });
  });

  it('skips short figure/table reference paragraphs and keeps text of disallowed elements', () => {
    const blocks = blocksFromElements(
      els('<p>Figure 1</p><table><tr><td><a href="x">link text</a></td></tr></table>'),
      BASE,
      0,
    );
    expect(blocks).toHaveLength(1);
    expect(blocks[0].kind).toBe('table');
    expect(blocks[0].kind === 'table' && blocks[0].html).toContain('link text');
    expect(blocks[0].kind === 'table' && blocks[0].html).not.toContain('<a');
  });

  it('treats a figure containing a table as a table', () => {
    const [b] = blocksFromElements(
      els('<figure><table><tr><td>1</td></tr></table><figcaption>Table 2. Values</figcaption></figure>'),
      BASE,
      1,
    );
    expect(b).toMatchObject({ kind: 'table', id: 's1-b0', label: 'Table 2', caption: 'Table 2. Values' });
  });
});
