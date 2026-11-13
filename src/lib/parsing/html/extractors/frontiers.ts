import { hasOwnHeading, hostIs, makeExtractor } from './common';

/** Frontiers journals (frontiersin.org). */
export const frontiersExtractor = makeExtractor({
  name: 'frontiers',
  matches: (url, doc) => hostIs(url, 'frontiersin.org') || doc.querySelector('.ArticleDetailsV4 .ArticleContent') !== null,
  root: (doc) => doc.querySelector('.ArticleContent'),
  isSection: (el) => el.tagName.toLowerCase() === 'div' && hasOwnHeading(el),
  figure: '.ArticleFigure, .ArticleTable',
  caption: '.ArticleFigure__title, .ArticleTable__title, figcaption, .ArticleTable__description',
  skip: '.Summary, .References__label, .ArticleFigure__header, .ArticleTable__header',
});
