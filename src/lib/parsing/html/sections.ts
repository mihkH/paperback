import type { Section } from '../model';
import { blocksFromElements } from './blocks';

export type Draft = { heading: string; depth: number; nodes: Element[]; children: Draft[] };

/** Number sections depth-first in final order, then build blocks with the owning index. */
export function buildSections(roots: Draft[], baseUrl: string): Section[] {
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
  return roots.map(build);
}
