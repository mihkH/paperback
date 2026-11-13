import { hostIs, makeExtractor } from './common';

/** Nature, Springer Link, BioMed Central and SpringerOpen (shared c-article markup). */
export const natureExtractor = makeExtractor({
  name: 'nature',
  matches: (url) =>
    hostIs(url, 'nature.com', 'link.springer.com', 'biomedcentral.com', 'springeropen.com'),
  root: (doc) => doc.querySelector('.c-article-body'),
  isSection: (el) => el.tagName.toLowerCase() === 'section',
  figure: '.c-article-section__figure, .c-article-table, figure',
  caption: 'figcaption, .c-article-section__figure-description, .c-article-table__figcaption',
  skip: '.c-article-recommendations, [data-title="Inline Recommendations"], .app-explore-related-subjects',
});
