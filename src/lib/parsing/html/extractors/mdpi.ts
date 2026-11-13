import { hasOwnHeading, hostIs, makeExtractor } from './common';

/** MDPI journals (mdpi.com). */
export const mdpiExtractor = makeExtractor({
  name: 'mdpi',
  matches: (url, doc) => hostIs(url, 'mdpi.com') || doc.querySelector('.html-body .html-p') !== null,
  root: (doc) => doc.querySelector('.html-body'),
  isSection: (el) => el.tagName.toLowerCase() === 'section' && hasOwnHeading(el),
  paragraph: 'div.html-p',
  figure: 'div.html-fig-wrap, div.html-table_wrap',
  caption: '.html-fig_description, .html-caption',
  skip: '.html-fig_show_box, .html-table_foot, .html-disclaimer',
});
