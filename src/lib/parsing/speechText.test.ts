import { describe, expect, it } from 'vitest';
import type { Paper } from './model';
import { buildQueue, buildSingle, isBackMatter, splitForTts, toSpeakable } from './speechText';

const paper: Paper = {
  id: 'p1',
  origin: 'url',
  sourceType: 'html',
  title: 'T',
  authors: [],
  completeness: 'full',
  importedAt: '',
  lastOpenedAt: '',
  sections: [
    {
      id: 's0',
      heading: 'Introduction',
      level: 1,
      blocks: [
        { kind: 'paragraph', id: 's0-b0', text: 'First paragraph.' },
        { kind: 'paragraph', id: 's0-b1', text: 'Second paragraph.' },
        {
          kind: 'figure',
          id: 's0-b2',
          label: 'Figure 1',
          caption: 'A cell.',
          image: { type: 'remote', url: 'x' },
        },
        { kind: 'table', id: 's0-b3', caption: 'Data', html: '<table></table>' },
      ],
    },
    {
      id: 's1',
      heading: '5. References',
      level: 1,
      blocks: [{ kind: 'paragraph', id: 's1-b0', text: 'Ref one.' }],
      children: [
        { id: 's2', heading: 'Sub', level: 2, blocks: [{ kind: 'paragraph', id: 's2-b0', text: 'Child.' }] },
      ],
    },
  ],
};

describe('toSpeakable', () => {
  it('removes citations', () => {
    expect(toSpeakable('Cells divide [12], [3–5] rapidly¹² (Smith et al., 2020; Lee, 2019).')).toBe(
      'Cells divide rapidly.',
    );
  });
  it('expands abbreviations', () => {
    expect(toSpeakable('See Fig. 2 and Figs. 3–4, as in Smith et al.')).toBe(
      'See Figure 2 and Figures 3–4, as in Smith and colleagues.',
    );
    expect(toSpeakable('e.g. this, i.e. that')).toBe('for example this, that is that');
  });
  it('cleans whitespace and orphaned punctuation', () => {
    expect(toSpeakable('One   two [1] , three [2].')).toBe('One two, three.');
    expect(toSpeakable('Keeps (see below) and plain, commas.')).toBe('Keeps (see below) and plain, commas.');
  });
});

describe('isBackMatter', () => {
  it('detects back matter', () => {
    expect(isBackMatter('5. References')).toBe(true);
    expect(isBackMatter('Acknowledgments')).toBe(true);
    expect(isBackMatter('Supplementary Information')).toBe(true);
    expect(isBackMatter('V. Bibliography')).toBe(true);
    expect(isBackMatter('A. Supplementary materials')).toBe(true);
    expect(isBackMatter('Results')).toBe(false);
  });
});

describe('buildQueue', () => {
  it('skips back matter, figures and tables without captions', () => {
    const q = buildQueue(paper, { readCaptions: false });
    expect(q).toHaveLength(2);
    expect(q[0].text.startsWith('Introduction. ')).toBe(true);
    expect(q[0]).toMatchObject({ blockId: 's0-b0', sectionId: 's0' });
  });
  it('includes figure captions', () => {
    const q = buildQueue(paper, { readCaptions: true });
    expect(q).toHaveLength(3);
    expect(q[2].text.startsWith('Figure 1. ')).toBe(true);
    expect(q[2].blockId).toBe('s0-b2');
  });
});

describe('buildSingle', () => {
  it('returns one item without heading prefix, even for back matter', () => {
    const q = buildSingle(paper, 's1-b0');
    expect(q).toEqual([{ blockId: 's1-b0', sectionId: 's1', text: 'Ref one.' }]);
  });
  it('returns empty for unknown id', () => {
    expect(buildSingle(paper, 'nope')).toEqual([]);
  });
});

describe('splitForTts', () => {
  it('splits on sentences within max', () => {
    const input = 'A. '.repeat(3000);
    const chunks = splitForTts(input, 4000);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.length <= 4000)).toBe(true);
    expect(chunks.join(' ')).toBe(input.trim());
  });
  it('hard-splits at last space', () => {
    const input = 'word '.repeat(1000).trim();
    expect(input.length).toBe(4999);
    const chunks = splitForTts(input, 4000);
    expect(chunks.every((c) => c.length <= 4000)).toBe(true);
    expect(chunks.join(' ')).toBe(input);
    expect(chunks[0].endsWith('word')).toBe(true);
  });
  it('returns single chunk for short text', () => {
    expect(splitForTts('Hi there.')).toEqual(['Hi there.']);
  });
});
