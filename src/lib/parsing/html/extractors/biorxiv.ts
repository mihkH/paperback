import { hasOwnHeading, hostIs, makeExtractor } from './common';

const MARKER = 'meta[name="citation_journal_title"][content="bioRxiv"], meta[name="citation_journal_title"][content="medRxiv"]';

/** bioRxiv and medRxiv (HighWire markup). */
export const biorxivExtractor = makeExtractor({
  name: 'biorxiv',
  matches: (url, doc) => hostIs(url, 'biorxiv.org', 'medrxiv.org') || doc.querySelector(MARKER) !== null,
  root: (doc) => doc.querySelector('.article.fulltext-view'),
  isSection: (el) => el.matches('div.section, div.subsection') && (hasOwnHeading(el) || !el.querySelector('h1,h2,h3,h4,h5,h6')),
  figure: 'div.fig, div.table',
  caption: '.fig-caption, .table-caption',
  skip: '.highwire-figure-links, .glossary, .cit-list, .highwire-journal-article-marker-start, .highwire-journal-article-marker-end',
});
