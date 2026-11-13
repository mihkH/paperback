import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Block, ParsedDoc, Section } from '../../model';
import { parseHtml } from '../parseHtml';
import { arxivExtractor } from './arxiv';
import { elsevierExtractor } from './elsevier';
import { EXTRACTORS } from './index';
import { natureExtractor } from './nature';
import { pmcExtractor } from './pmc';

const fixture = (name: string) =>
  readFileSync(resolve(process.cwd(), 'src/test/fixtures/html/sites', name), 'utf8');

const URLS = {
  pmc: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7096066/',
  arxiv: 'https://arxiv.org/html/1706.03762',
  nature: 'https://www.nature.com/articles/s41586-020-2649-2',
  cell: 'https://www.cell.com/cell/fulltext/S0092-8674(24)00000-0',
};

const flat = (sections: Section[]): Section[] =>
  sections.flatMap((s) => [s, ...flat(s.children ?? [])]);
const blocksOf = (doc: ParsedDoc): Block[] => flat(doc.sections).flatMap((s) => s.blocks);
const kindCount = (doc: ParsedDoc, kind: Block['kind']) =>
  blocksOf(doc).filter((b) => b.kind === kind).length;
const CHROME = /Download PDF|Open in new tab|View Large Image|Download figure|PowerPoint slide|Open in figure viewer/i;
const texts = (doc: ParsedDoc) =>
  blocksOf(doc).map((b) => (b.kind === 'paragraph' ? b.text : b.caption));
const dom = (html: string) => new DOMParser().parseFromString(html, 'text/html');

describe('extractor matching', () => {
  const cases = [
    ['pmc', pmcExtractor],
    ['arxiv', arxivExtractor],
    ['nature', natureExtractor],
    ['cell', elsevierExtractor],
  ] as const;
  const empty = dom('<html><body></body></html>');
  for (const [key, ex] of cases) {
    it(`${ex.name} matches only its own sites`, () => {
      for (const [other, url] of Object.entries(URLS)) {
        expect(ex.matches(new URL(url), empty)).toBe(other === key);
      }
    });
  }

  it('matches the alternative hostnames', () => {
    const m = (ex: { matches(u: URL, d: Document): boolean }, u: string) => ex.matches(new URL(u), empty);
    expect(m(pmcExtractor, 'https://europepmc.org/article/PMC/PMC7096066')).toBe(true);
    expect(m(pmcExtractor, 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7096066/')).toBe(true);
    expect(m(pmcExtractor, 'https://www.ncbi.nlm.nih.gov/pubmed/32226695')).toBe(false);
    expect(m(arxivExtractor, 'https://ar5iv.labs.arxiv.org/html/1706.03762')).toBe(true);
    expect(m(arxivExtractor, 'https://arxiv.org/abs/1706.03762')).toBe(false);
    expect(m(natureExtractor, 'https://link.springer.com/article/10.1007/s00000-000-0000-0')).toBe(true);
    expect(m(natureExtractor, 'https://genomebiology.biomedcentral.com/articles/10.1186/s13059-000')).toBe(true);
    expect(m(natureExtractor, 'https://notnature.com/x')).toBe(false);
    expect(m(elsevierExtractor, 'https://www.sciencedirect.com/science/article/pii/S0000000000000000')).toBe(true);
    expect(m(elsevierExtractor, 'https://www.thelancet.com/journals/lancet/article/PIIS0000-0000(00)00000-0/fulltext')).toBe(true);
  });

  it('registers the extractors in order', () => {
    expect(EXTRACTORS.map((e) => e.name)).toEqual(['pmc', 'arxiv', 'nature', 'elsevier']);
  });
});

describe('PMC extractor (real page)', () => {
  const doc = parseHtml(fixture('pmc.html'), URLS.pmc);
  it('extracts metadata and section headings', () => {
    expect(doc.title).toMatch(/^Acetazolamide, Nifedipine/);
    expect(doc.doi).toBe('10.7759/cureus.7343');
    expect(doc.sections.map((s) => s.heading)).toEqual([
      'Abstract',
      'Introduction and background',
      'Review',
      'Conclusions',
      'Footnotes',
      'References',
    ]);
    expect(doc.sections.map((s) => s.id)).toEqual(['s0', 's1', 's2', 's3', 's4', 's5']);
  });
  it('extracts the tables with labels and no figures', () => {
    expect(kindCount(doc, 'table')).toBe(2);
    expect(kindCount(doc, 'figure')).toBe(0);
    const table = blocksOf(doc).find((b) => b.kind === 'table');
    if (table?.kind !== 'table') throw new Error('no table');
    expect(table.label).toBe('Table 1');
    expect(table.html).toContain('<td colspan="1" rowspan="1">Pao2:FiO2 ratio</td>');
  });
  it('drops UI chrome and keyword lines', () => {
    expect(texts(doc).filter((t) => CHROME.test(t))).toEqual([]);
    expect(texts(doc).some((t) => t.startsWith('Keywords:'))).toBe(false);
  });
  it('extracts figures from PMC figure containers', () => {
    const html = `<html><body><main class="main-article-body"><section id="sec1"><h2>Results</h2>
      <p>Some paragraph that is long enough to keep around.</p>
      <section class="fig" id="F1"><h3 class="obj_head">Figure 1</h3>
        <figure class="fig"><a href="/figures/1"><img src="/img/f1.jpg" alt=""></a>
        <figcaption><p>Caption of the figure. <a href="#">Open in new tab</a></p></figcaption></figure></section>
      </section></main></body></html>`;
    const d = parseHtml(html, URLS.pmc);
    const fig = blocksOf(d).find((b) => b.kind === 'figure');
    if (fig?.kind !== 'figure') throw new Error('no figure');
    expect(fig.image).toEqual({ type: 'remote', url: 'https://pmc.ncbi.nlm.nih.gov/img/f1.jpg' });
    expect(fig.label).toBe('Figure 1');
    expect(fig.caption).not.toMatch(CHROME);
  });
  it('falls back to the generic parser without a body container', () => {
    const d = parseHtml('<html><body><h2>Only</h2><p>Plain page without PMC markup at all.</p></body></html>', URLS.pmc);
    expect(d.sections.length).toBeGreaterThan(0);
  });
});

describe('arXiv extractor (real page)', () => {
  const doc = parseHtml(fixture('arxiv.html'), URLS.arxiv);
  it('extracts nested numbered sections', () => {
    expect(doc.title).toBe('Attention Is All You Need');
    expect(doc.sections.map((s) => s.heading)).toEqual([
      'Abstract',
      '1 Introduction',
      '2 Background',
      '3 Model Architecture',
      '4 Why Self-Attention',
      '5 Training',
      '6 Results',
      '7 Conclusion',
      'References',
      'Attention Visualizations',
    ]);
    const arch = doc.sections[3];
    expect(arch.children?.map((c) => c.heading).filter((h) => /^3\.\d /.test(h))).toEqual([
      '3.1 Encoder and Decoder Stacks',
      '3.2 Attention',
      '3.3 Position-wise Feed-Forward Networks',
      '3.4 Embeddings and Softmax',
      '3.5 Positional Encoding',
    ]);
    const attention = arch.children?.find((c) => c.heading === '3.2 Attention');
    expect(attention?.children?.map((c) => c.heading)).toEqual([
      '3.2.1 Scaled Dot-Product Attention',
      '3.2.2 Multi-Head Attention',
      '3.2.3 Applications of Attention in our Model',
    ]);
    expect(doc.sections[3].level).toBe(1);
    expect(attention?.level).toBe(2);
    expect(attention?.children?.[0].level).toBe(3);
  });
  it('extracts figures, tables and resolves images', () => {
    expect(kindCount(doc, 'figure')).toBe(2); // the three SVG <object> figures degrade to caption paragraphs
    expect(kindCount(doc, 'table')).toBe(4);
    const fig = blocksOf(doc).find((b) => b.kind === 'figure');
    if (fig?.kind !== 'figure' || fig.image.type !== 'remote') throw new Error('no figure');
    expect(fig.image.url).toMatch(/^https:\/\/arxiv\.org\/html\/1706\.03762/);
    expect(fig.label).toMatch(/^Figure \d/);
  });
  it('does not turn display equations into tables or leave math duplicated', () => {
    const t = texts(doc).join('\n');
    expect(blocksOf(doc).filter((b) => b.kind === 'table').every((b) => b.kind === 'table' && b.caption)).toBe(true);
    expect(t).not.toContain('application/x-tex');
  });
  it('has no UI chrome and counts as full text', () => {
    expect(texts(doc).filter((x) => CHROME.test(x))).toEqual([]);
    expect(doc.completeness).toBe('full');
  });
});

describe('Nature/Springer extractor (real page)', () => {
  const doc = parseHtml(fixture('nature.html'), URLS.nature);
  it('extracts metadata and section headings', () => {
    expect(doc.title).toBe('Array programming with NumPy');
    expect(doc.journal).toBe('Nature');
    expect(doc.sections.map((s) => s.heading)).toEqual([
      'Abstract',
      'Main',
      'NumPy arrays',
      'Scientific Python ecosystem',
      'Array proliferation and interoperability',
      'Discussion',
      'References',
      'Acknowledgements',
      'Author information',
      'Ethics declarations',
      'Additional information',
      'Supplementary information',
      'Rights and permissions',
      'About this article',
    ]);
  });
  it('extracts figures with captions and absolute images', () => {
    expect(kindCount(doc, 'figure')).toBe(3);
    const fig = blocksOf(doc).find((b) => b.kind === 'figure');
    if (fig?.kind !== 'figure' || fig.image.type !== 'remote') throw new Error('no figure');
    expect(fig.label).toBe('Fig. 1');
    expect(fig.caption).toContain('The NumPy array data structure and its associated metadata fields');
    expect(fig.image.url).toMatch(/^https:\/\/media\.springernature\.com\//);
  });
  it('has no UI chrome', () => {
    expect(texts(doc).filter((t) => CHROME.test(t) || /Full size (image|table)/.test(t))).toEqual([]);
  });
  it('extracts tables from Nature table containers', () => {
    const html = `<html><body><div class="c-article-body"><section data-title="Results"><div class="c-article-section">
      <h2 class="c-article-section__title">Results</h2><div class="c-article-section__content">
      <p>A paragraph that is long enough to be kept in the output.</p>
      <div class="c-article-table" data-test="inline-table"><figure><figcaption class="c-article-table__figcaption"><b>Table 1</b> Summary of results.</figcaption>
      <div class="c-article-table__content"><table><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table></div>
      <a href="/t1">Full size table</a></figure></div></div></div></section></div></body></html>`;
    const d = parseHtml(html, URLS.nature);
    const table = blocksOf(d).find((b) => b.kind === 'table');
    if (table?.kind !== 'table') throw new Error('no table');
    expect(table.label).toBe('Table 1');
    expect(table.caption).not.toMatch(/Full size/);
  });
});

describe('Elsevier/Cell extractor (synthetic page)', () => {
  const doc = parseHtml(fixture('cell.html'), URLS.cell);
  it('keeps Highlights, Summary, Graphical abstract and References as sections', () => {
    expect(doc.title).toBe('Synthetic Circuit Logic in Cultured Neurons');
    expect(doc.sections.map((s) => s.heading)).toEqual([
      'Highlights',
      'Summary',
      'Graphical abstract',
      'Introduction',
      'Results',
      'Discussion',
      'Limitations of the study',
      'References',
    ]);
    expect(doc.sections[4].children?.map((c) => c.heading)).toEqual([
      'Circuits compute AND and OR',
      'Feedback sharpens thresholds',
    ]);
    expect(doc.sections[0].blocks.map((b) => (b.kind === 'paragraph' ? b.text : ''))).toEqual([
      'Synthetic circuits compute logic in cultured neurons',
      'Feedback sharpens the response threshold',
    ]);
  });
  it('extracts figures and tables without chrome', () => {
    expect(kindCount(doc, 'figure')).toBe(2);
    expect(kindCount(doc, 'table')).toBe(1);
    const fig = blocksOf(doc).find((b) => b.kind === 'figure' && b.label === 'Figure 1');
    if (fig?.kind !== 'figure') throw new Error('no figure');
    expect(fig.image).toEqual({ type: 'remote', url: 'https://www.cell.com/cms/asset/fig1-large.jpg' });
    expect(fig.caption).toBe('Figure 1 Two-input circuit behavior.');
    expect(texts(doc).filter((t) => CHROME.test(t))).toEqual([]);
  });
  it('drops a paragraph that is only UI chrome but keeps its neighbours', () => {
    const intro = doc.sections[3].blocks.filter((b) => b.kind === 'paragraph');
    expect(intro).toHaveLength(2);
  });
});
