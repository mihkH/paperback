import { describe, expect, it } from 'vitest';
import type { Block, Section } from '../model';
import { layoutToDocument } from './layout';
import type { PdfPageText, PdfTextItem } from './types';

const W = 612;
const H = 792;

type Opts = { size?: number; bold?: boolean };

/** One positioned run of text; width approximates 0.5em per character. */
function item(str: string, x: number, y: number, { size = 10, bold = false }: Opts = {}): PdfTextItem {
  return {
    str,
    x,
    y,
    w: str.length * size * 0.5,
    h: size,
    fontName: bold ? 'F-Bold' : 'F-Regular',
    fontSize: size,
    bold,
  };
}

function page(pageNumber: number, items: PdfTextItem[]): PdfPageText {
  return { pageNumber, width: W, height: H, items };
}

/** Stack lines downwards from `top` at 12-unit spacing, all at x = 72. */
function lines(texts: string[], top: number, opts: Opts = {}, x = 72): PdfTextItem[] {
  return texts.map((t, i) => item(t, x, top - i * 12, opts));
}

function flatSections(sections: Section[]): Section[] {
  return sections.flatMap((s) => [s, ...flatSections(s.children ?? [])]);
}

function allText(sections: Section[]): string {
  return flatSections(sections)
    .flatMap((s) => s.blocks)
    .map((b: Block) => (b.kind === 'paragraph' ? b.text : b.caption))
    .join('\n');
}

const BODY = 'Body text line that runs along';

describe('layoutToDocument', () => {
  it('drops a footer repeated on every page', () => {
    const doc = layoutToDocument([
      page(1, [...lines([BODY, BODY], 700), item('Page 1', 290, 30)]),
      page(2, [...lines([BODY, BODY], 700), item('Page 2', 290, 30)]),
    ]);
    const text = allText(doc.sections);
    expect(text).toContain('Body text');
    expect(text).not.toContain('Page');
  });

  it('keeps margin lines when there is only one page', () => {
    const doc = layoutToDocument([page(1, [...lines([BODY], 700), item('Page 1', 290, 30)])]);
    expect(allText(doc.sections)).toContain('Page 1');
  });

  it('does not drop a top-margin line that appears on only one of two pages', () => {
    const doc = layoutToDocument([
      page(1, [item('Only once up here', 72, 760), ...lines([BODY], 700)]),
      page(2, lines([BODY], 700)),
    ]);
    expect(allText(doc.sections)).toContain('Only once up here');
  });

  it('reads the left column before the right column', () => {
    // 13 lines: 1 full-width title (under 10% span the gutter), 6 per column.
    const left = ['alpha left one', 'alpha left two', 'alpha left three', 'a4', 'a5', 'a6'];
    const right = ['omega right one', 'omega right two', 'omega right three', 'o4', 'o5', 'o6'];
    const doc = layoutToDocument([
      page(1, [
        item('A Wide Title Spanning The Whole Page Width', 100, 740, { size: 18 }),
        ...right.map((t, i) => item(t, 330, 700 - i * 12)),
        ...left.map((t, i) => item(t, 72, 700 - i * 12)),
      ]),
    ]);
    expect(doc.title).toBe('A Wide Title Spanning The Whole Page Width');
    const text = allText(doc.sections);
    expect(text).toContain('alpha left one alpha left two alpha left three');
    expect(text).toContain('omega right one omega right two omega right three');
    expect(text.indexOf('a6')).toBeLessThan(text.indexOf('omega right one'));
  });

  it('joins a hyphenated word split across lines', () => {
    const doc = layoutToDocument([page(1, lines(['Many cellular signal-', 'ing pathways are active.'], 700))]);
    expect(allText(doc.sections)).toBe('Many cellular signaling pathways are active.');
  });

  it('keeps the hyphen when the next line starts uppercase', () => {
    const doc = layoutToDocument([page(1, lines(['We used the Michaelis-', 'Menten model here.'], 700))]);
    expect(allText(doc.sections)).toBe('We used the Michaelis-Menten model here.');
  });

  it('turns numbered and larger-font lines into sections, but not sentences', () => {
    const doc = layoutToDocument([
      page(1, [
        item('Stress Responses in Yeast', 72, 740, { size: 18 }),
        item('1 Introduction', 72, 700),
        ...lines([BODY, 'This ordinary sentence ends with a period.'], 680),
        item('Results', 72, 630, { size: 14 }),
        ...lines([BODY], 610),
        item('A bold sentence that ends with a period.', 72, 580, { bold: true }),
        ...lines([BODY], 568),
      ]),
    ]);
    expect(doc.title).toBe('Stress Responses in Yeast');
    expect(flatSections(doc.sections).map((s) => s.heading)).toEqual(['1 Introduction', 'Results']);
    expect(doc.sections.map((s) => s.level)).toEqual([1, 1]);
    expect(allText(doc.sections)).toContain('This ordinary sentence ends with a period.');
    expect(allText(doc.sections)).toContain('A bold sentence that ends with a period.');
  });

  it('joins a large-font heading wrapped onto two lines, but not two spaced headings', () => {
    const doc = layoutToDocument([
      page(1, [
        item('1 Introduction', 72, 720),
        ...lines([BODY], 700),
        item('Results of the long', 72, 670, { size: 14 }),
        item('experiment series', 72, 654, { size: 14 }),
        ...lines([BODY], 634),
        item('Discussion of things', 72, 600, { size: 14 }),
        item('Closing remarks', 72, 560, { size: 14 }),
        ...lines([BODY], 540),
      ]),
    ]);
    expect(doc.sections.map((s) => s.heading)).toEqual([
      '1 Introduction',
      'Results of the long experiment series',
      'Discussion of things',
      'Closing remarks',
    ]);
  });

  it('nests numbered subsections and assigns ids depth-first', () => {
    const doc = layoutToDocument([
      page(1, [
        item('2 Methods', 72, 700),
        ...lines([BODY], 680),
        item('2.1 Cell culture', 72, 650),
        ...lines([BODY], 630),
        item('2.1.1 Media', 72, 600),
        ...lines([BODY], 580),
        item('3 Results', 72, 550),
        ...lines([BODY], 530),
      ]),
    ]);
    const [methods, results] = doc.sections;
    expect(methods.heading).toBe('2 Methods');
    expect(methods.id).toBe('s0');
    const culture = methods.children![0];
    expect(culture).toMatchObject({ id: 's1', heading: '2.1 Cell culture', level: 2 });
    expect(culture.children![0]).toMatchObject({ id: 's2', heading: '2.1.1 Media', level: 3 });
    expect(culture.children![0].blocks[0].id).toBe('s2-b0');
    expect(results).toMatchObject({ id: 's3', heading: '3 Results', level: 1 });
  });

  it('recognises known section names and roman-numeral headings', () => {
    const doc = layoutToDocument([
      page(1, [
        item('ABSTRACT', 72, 700),
        ...lines([BODY], 680),
        item('II. Related Work', 72, 650),
        ...lines([BODY], 630),
        item('Acknowledgements', 72, 600),
        ...lines([BODY], 580),
      ]),
    ]);
    expect(doc.sections.map((s) => [s.heading, s.level])).toEqual([
      ['ABSTRACT', 1],
      ['II. Related Work', 1],
      ['Acknowledgements', 1],
    ]);
  });

  it('splits paragraphs on a large vertical gap and on a first-line indent', () => {
    const doc = layoutToDocument([
      page(1, [
        item('First paragraph line one', 72, 700),
        item('first paragraph line two.', 72, 688),
        item('Second paragraph after gap', 72, 650),
        item('second paragraph line two.', 72, 638),
        item('Third paragraph indented', 90, 626),
        item('third paragraph line two.', 72, 614),
      ]),
    ]);
    const blocks = doc.sections[0].blocks.map((b) => (b.kind === 'paragraph' ? b.text : ''));
    expect(blocks).toEqual([
      'First paragraph line one first paragraph line two.',
      'Second paragraph after gap second paragraph line two.',
      'Third paragraph indented third paragraph line two.',
    ]);
  });

  it('emits a figure block and a caption hit for a figure caption', () => {
    const doc = layoutToDocument([
      page(1, [item('1 Introduction', 72, 700), ...lines([BODY], 680)]),
      page(2, [
        ...lines([BODY], 700),
        item('Figure 2. Cells under stress', 72, 400),
        item('Table 1: Strains used', 72, 300),
        item('Fig. 3 Growth curves', 72, 200),
      ]),
    ]);
    const blocks = doc.sections[0].blocks;
    const fig = blocks.find((b) => b.kind === 'figure' && b.label === 'Figure 2');
    expect(fig).toEqual({
      kind: 'figure',
      id: fig!.id,
      label: 'Figure 2',
      caption: 'Figure 2. Cells under stress',
      image: { type: 'blob', key: `img:__PAPER__:${fig!.id}` },
    });
    const hit = doc.captions.find((c) => c.label === 'Figure 2')!;
    expect(hit).toMatchObject({ kind: 'figure', caption: 'Figure 2. Cells under stress', pageNumber: 2 });
    expect(hit.blockId).toBe(fig!.id);
    expect(hit).toMatchObject({ sectionIndex: 0, blockIndex: blocks.indexOf(fig!) });
    expect(hit.bbox.x).toBe(72);
    expect(hit.bbox.y).toBe(400);
    expect(hit.bbox.h).toBe(10);
    expect(hit.bbox.w).toBeCloseTo('Figure 2. Cells under stress'.length * 5);

    const table = blocks.find((b) => b.kind === 'table')!;
    expect(table).toEqual({
      kind: 'table',
      id: table.id,
      label: 'Table 1',
      caption: 'Table 1: Strains used',
      image: { type: 'blob', key: `img:__PAPER__:${table.id}` },
    });
    expect(blocks.some((b) => b.kind === 'figure' && b.label === 'Figure 3')).toBe(true);
    expect(doc.captions.map((c) => c.label)).toEqual(['Figure 2', 'Table 1', 'Figure 3']);
  });

  it('identifies a caption in a nested subsection by block id and depth-first section index', () => {
    const doc = layoutToDocument([
      page(1, [
        item('1 Introduction', 72, 720),
        ...lines([BODY], 700),
        item('2 Results', 72, 670),
        ...lines([BODY], 650),
        item('2.1 Growth', 72, 620),
        ...lines([BODY], 600),
        item('Figure 4. Growth over time', 72, 560),
      ]),
    ]);
    const all = flatSections(doc.sections);
    const owner = all.find((s) => s.blocks.some((b) => b.kind === 'figure'))!;
    const fig = owner.blocks.find((b) => b.kind === 'figure')!;
    expect(owner.heading).toBe('2.1 Growth');
    expect(doc.sections[1].children![0]).toBe(owner);

    const [hit] = doc.captions;
    expect(hit.blockId).toBe(fig.id);
    expect(hit.sectionIndex).toBe(Number(/^s(\d+)$/.exec(owner.id)![1]));
    expect(hit.sectionIndex).toBe(2);
    expect(owner.blocks[hit.blockIndex]).toBe(fig);
  });

  it('extracts the authors between the title and the abstract', () => {
    const doc = layoutToDocument([
      page(1, [
        item('A Study of Things', 72, 740, { size: 18 }),
        item('Alice Smith1, Bob Jones2,* and Carol White†', 72, 715, { size: 11 }),
        item('Abstract', 72, 680),
        ...lines([BODY], 660),
      ]),
    ]);
    expect(doc.title).toBe('A Study of Things');
    expect(doc.authors).toEqual(['Alice Smith', 'Bob Jones', 'Carol White']);
    expect(allText(doc.sections)).not.toContain('Alice');
    expect(doc.sections.map((s) => s.heading)).toEqual(['Abstract']);
  });

  it('falls back to a single "Article" section with uniform text', () => {
    const doc = layoutToDocument([page(1, lines([BODY, BODY, 'and it ends here.'], 700))]);
    expect(doc.sections).toHaveLength(1);
    expect(doc.sections[0]).toMatchObject({ id: 's0', heading: 'Article', level: 1 });
    expect(doc.sections[0].blocks[0]).toMatchObject({ kind: 'paragraph', id: 's0-b0' });
    expect(doc.title).toBe('');
  });

  it('puts body text before the first heading into a leading "Article" section', () => {
    const doc = layoutToDocument([
      page(1, [...lines(['Some preface words here.'], 720), item('1 Introduction', 72, 690), ...lines([BODY], 670)]),
    ]);
    expect(doc.sections.map((s) => s.heading)).toEqual(['Article', '1 Introduction']);
  });
});
