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

  it('keeps two columns apart on a page with a long full-width figure caption', () => {
    // 6 caption lines out of 18 (a third) span the gutter; the columns are still columns.
    const left = ['alpha left one', 'alpha left two', 'alpha left three', 'alpha left four', 'alpha left five', 'alpha left six'];
    const right = ['omega right one', 'omega right two', 'omega right three', 'omega right four', 'omega right five', 'omega right six'];
    const caption = Array.from({ length: 6 }, (_, i) => (i ? 'caption continues across the whole width' : 'Fig. 1. A caption that runs across the whole width'));
    const doc = layoutToDocument([
      page(1, [
        ...right.map((t, i) => item(t, 330, 700 - i * 12)),
        ...left.map((t, i) => item(t, 72, 700 - i * 12)),
        ...caption.map((t, i) => item(t, 72, 300 - i * 12, { size: 20 })),
      ]),
    ]);
    const text = allText(doc.sections);
    expect(text).toContain('alpha left one alpha left two alpha left three alpha left four alpha left five alpha left six');
    expect(text).toContain('omega right one omega right two omega right three omega right four omega right five omega right six');
  });

  it('does not mistake body text for headings when a long small-print reference list follows', () => {
    const body = ['Sleep is shaped by ecological processes over evolutionary', 'timescales and occurs throughout the animal kingdom, in', 'organisms ranging from jellyfish to sharks and monkeys.'];
    const refs = Array.from({ length: 40 }, (_, i) => `Author ${i}, A. (2020). A long reference title in small print number ${i}`);
    const doc = layoutToDocument([
      page(1, [item('1 Introduction', 72, 720), ...lines(body, 700)]),
      page(2, [item('References', 72, 720), ...refs.map((t, i) => item(t, 72, 700 - i * 8, { size: 7 }))]),
    ]);
    const intro = flatSections(doc.sections).find((s) => s.heading === '1 Introduction')!;
    expect(intro.blocks.map((b) => (b.kind === 'paragraph' ? b.text : ''))).toEqual([body.join(' ')]);
  });

  it('keeps an abstract set as an indented block as one paragraph', () => {
    const abs = ['Sleep is ubiquitous in the animal kingdom and yet displays', 'considerable variation in its extent and form in the wild,', 'so ecological factors likely play a strong role in it.'];
    const doc = layoutToDocument([
      page(1, [item('A Title Of The Review Article', 57, 740, { size: 20 }), item('Abstract', 81, 712), ...lines(abs, 700, {}, 81)]),
    ]);
    const paras = flatSections(doc.sections).flatMap((s) => s.blocks).map((b) => (b.kind === 'paragraph' ? b.text : ''));
    expect(paras).toEqual([abs.join(' ')]);
  });

  it('drops alternating odd/even running headers', () => {
    // Eleven pages: the journal name on even pages, the article title on odd pages after the first.
    const pages = Array.from({ length: 11 }, (_, i) =>
      page(i + 1, [
        ...(i === 0 ? [] : [item(i % 2 ? 'Journal Of Sleep' : 'The ecology of sleep', 72, 760)]),
        ...lines([BODY, BODY], 700),
      ]),
    );
    const text = allText(layoutToDocument(pages).sections);
    expect(text).not.toContain('Journal Of Sleep');
    expect(text).not.toContain('The ecology of sleep');
  });

  it('keeps superscripts and subscripts on their line', () => {
    const doc = layoutToDocument([
      page(1, [
        item('Sleep was recorded from the 1', 72, 700, { size: 12 }),
        item('st', 246, 704, { size: 8 }),
        item(' day onwards in all lizards,', 254, 700, { size: 12 }),
        item('and model fit was weak (R', 72, 680, { size: 12 }),
        item('2', 222, 677, { size: 8 }),
        item(' = 0.09) for every model.', 226, 680, { size: 12 }),
      ]),
    ]);
    const paras = flatSections(doc.sections).flatMap((s) => s.blocks).map((b) => (b.kind === 'paragraph' ? b.text : ''));
    expect(paras).toEqual(['Sleep was recorded from the 1st day onwards in all lizards, and model fit was weak (R2 = 0.09) for every model.']);
  });

  it('rejoins a paragraph that a figure caption interrupts mid-sentence', () => {
    // Page 1 ends mid-sentence; page 2 opens with a figure caption, then the sentence goes on.
    const doc = layoutToDocument([
      page(1, lines(['Sleep sites of chameleons tend to be located on', 'unstable perches, either on narrow'], 120)),
      page(2, [
        ...lines(['Fig. 2. Taxonomic patterns across reptile families.'], 700),
        ...lines(['plants or thin perches on trees, which', 'may serve as an early warning system.'], 650),
      ]),
    ]);
    const blocks = flatSections(doc.sections).flatMap((s) => s.blocks);
    expect(blocks.map((b) => b.kind)).toEqual(['paragraph', 'figure']);
    expect(blocks[0].kind === 'paragraph' && blocks[0].text).toBe(
      'Sleep sites of chameleons tend to be located on unstable perches, either on narrow plants or thin perches on trees, which may serve as an early warning system.',
    );
  });

  it('does not join across a caption when the paragraph before it is finished', () => {
    const doc = layoutToDocument([
      page(1, lines(['The first paragraph runs over', 'two lines and ends here.'], 120)),
      page(2, [...lines(['Fig. 2. A caption.'], 700), ...lines(['but this one starts lowercase', 'and is its own paragraph.'], 650)]),
    ]);
    const blocks = flatSections(doc.sections).flatMap((s) => s.blocks);
    expect(blocks.map((b) => b.kind)).toEqual(['paragraph', 'figure', 'paragraph']);
  });

  it('drops margin line numbers and keeps each paragraph whole', () => {
    // A preprint with numbered lines in the left margin: the numbers are not text and not indents.
    const body = [
      'Sleep occurs across the animal kingdom and is essential for',
      'physiological processes, performance, and survival of the',
      'animals that were studied in the wild over several years.',
      'Urbanization presents a challenging environment for sleeping',
      'animals, and also provides a test of the variation in sleep.',
    ];
    const ys = [700, 680, 660, 620, 600];
    const doc = layoutToDocument([
      page(1, [
        ...body.map((t, i) => item(t, 72, ys[i], { size: 12 })),
        ...[20, 21, 22, 23, 24, 25].map((n, i) => item(String(n), 42, 700 - i * 20, { size: 11 })),
      ]),
    ]);
    const paras = flatSections(doc.sections).flatMap((s) => s.blocks).map((b) => (b.kind === 'paragraph' ? b.text : ''));
    expect(paras).toEqual([body.slice(0, 3).join(' '), body.slice(3).join(' ')]);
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
