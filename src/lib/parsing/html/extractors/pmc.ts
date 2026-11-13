import { hostIs, makeExtractor } from './common';

/** PubMed Central (new and legacy) and Europe PMC. */
export const pmcExtractor = makeExtractor({
  name: 'pmc',
  matches: (url) =>
    hostIs(url, 'pmc.ncbi.nlm.nih.gov', 'europepmc.org') ||
    (hostIs(url, 'ncbi.nlm.nih.gov') && /^\/pmc(\/|$)/i.test(url.pathname)),
  root: (doc) =>
    doc.querySelector('.main-article-body, .article-body, #maincontent .article, div.article') ??
    doc.querySelector('article'),
  isSection: (el) => el.tagName.toLowerCase() === 'section' || el.matches('div.sec, div.abstract'),
  figure: 'figure, section.fig, section.tw, div.fig, div.table-wrap',
  caption: 'figcaption, .obj_head, .caption',
  skip: '.kwd-group, .ref-list_sec',
});
