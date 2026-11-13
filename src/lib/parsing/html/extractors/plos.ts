import { hasOwnHeading, hostIs, makeExtractor } from './common';

/** PLOS journals (journals.plos.org). */
export const plosExtractor = makeExtractor({
  name: 'plos',
  matches: (url, doc) => hostIs(url, 'journals.plos.org') || doc.querySelector('#artText.article-text') !== null,
  root: (doc) => doc.querySelector('#artText, .article-text'),
  isSection: (el) => el.matches('div.toc-section, div.section, div.abstract') && hasOwnHeading(el),
  figure: 'div.figure',
  caption: '.figcaption, .figure > p',
  skip: '.articleinfo, .ref-tooltip, .figshare_widget, .figure-inline-download, ol.references',
});
