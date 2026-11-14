import { describe, expect, it } from 'vitest';
import { assessCompleteness } from './completeness';
import type { Section } from './model';

function section(index: number, heading: string, chars: number): Section {
  return {
    id: `s${index}`,
    heading,
    level: 1,
    blocks: [{ kind: 'paragraph', id: `s${index}-b0`, text: 'x'.repeat(chars) }],
  };
}

describe('assessCompleteness', () => {
  it('is partial at 2999 chars in 2 sections', () => {
    expect(assessCompleteness([section(0, 'Intro', 1500), section(1, 'Methods', 1499)])).toBe('partial');
  });
  it('is full at 3000 chars in 2 sections', () => {
    expect(assessCompleteness([section(0, 'Intro', 1500), section(1, 'Methods', 1500)])).toBe('full');
  });
  it('is partial when 3000 chars sit in one section', () => {
    expect(assessCompleteness([section(0, 'Intro', 3000)])).toBe('partial');
  });
  it('is partial at 5999 chars in one section', () => {
    expect(assessCompleteness([section(0, 'Article', 5999)])).toBe('partial');
  });
  it('is full at 6000 chars in a single section', () => {
    expect(assessCompleteness([section(0, 'Article', 6000)])).toBe('full');
  });
  it('is partial at 1500 chars', () => {
    expect(assessCompleteness([section(0, 'Intro', 1500)])).toBe('partial');
  });
  it('is abstract-only below 1500 chars', () => {
    expect(assessCompleteness([section(0, 'Intro', 1499)])).toBe('abstract-only');
  });
  it('ignores abstract and back matter, including numbered headings', () => {
    expect(
      assessCompleteness([
        section(0, 'Abstract', 5000),
        section(1, '1. Abstract', 5000),
        section(2, 'References', 5000),
        section(3, 'Intro', 1000),
      ]),
    ).toBe('abstract-only');
  });
  it('counts nested sections', () => {
    const parent = section(0, 'Methods', 1500);
    parent.children = [section(1, 'Sub', 1500)];
    expect(assessCompleteness([parent])).toBe('full');
  });
});
