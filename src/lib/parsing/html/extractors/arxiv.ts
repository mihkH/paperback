import { hostIs, makeExtractor } from './common';

/** arxiv.org/html (LaTeXML) and ar5iv. */
export const arxivExtractor = makeExtractor({
  name: 'arxiv',
  matches: (url) =>
    (hostIs(url, 'arxiv.org') && /^\/html\//.test(url.pathname) && !hostIs(url, 'ar5iv.labs.arxiv.org')) ||
    hostIs(url, 'ar5iv.labs.arxiv.org', 'ar5iv.org'),
  root: (doc) => doc.querySelector('article.ltx_document, .ltx_page_content'),
  isSection: (el) => el.tagName.toLowerCase() === 'section' || el.classList.contains('ltx_abstract'),
  figure: 'figure',
  caption: 'figcaption',
  bareTables: false, // bare tables are display equations; real tables sit inside figure.ltx_table
  skip: '.ltx_authors, .ltx_dates, .ltx_keywords, .ltx_page_logo, .ltx_role_footnote',
});
