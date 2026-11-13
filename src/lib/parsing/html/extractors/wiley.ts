import { hasOwnHeading, hostIs, makeExtractor } from './common';

/** Wiley Online Library (onlinelibrary.wiley.com and its subdomains). */
export const wileyExtractor = makeExtractor({
  name: 'wiley',
  matches: (url, doc) => hostIs(url, 'onlinelibrary.wiley.com') || doc.querySelector('.article__body .article-section__content') !== null,
  root: (doc) => doc.querySelector('.article__body'),
  isSection: (el) => el.tagName.toLowerCase() === 'section' && hasOwnHeading(el),
  figure: 'figure, div.article-table-content',
  caption: 'figcaption, .article-table-caption',
  skip: '.figure-extra, .table-extra',
});
