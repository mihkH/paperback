import { hostIs, makeExtractor } from './common';

/** Cell Press, ScienceDirect and The Lancet. Highlights, graphical abstract and references stay as sections. */
export const elsevierExtractor = makeExtractor({
  name: 'elsevier',
  matches: (url) => hostIs(url, 'cell.com', 'sciencedirect.com', 'thelancet.com'),
  root: (doc) => doc.querySelector('.article__body, #bodymatter, article, #body'),
  isSection: (el) => el.tagName.toLowerCase() === 'section',
  paragraph: 'p, div.section-paragraph, div[role="paragraph"], div.u-margin-s-bottom[id^="p"]',
  figure: 'figure, div.figure-wrap, div.tables, div.table-wrap',
  caption: 'figcaption, .captions, .table-caption',
});
