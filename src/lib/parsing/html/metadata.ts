export type HtmlMetadata = {
  title?: string;
  authors: string[];
  journal?: string;
  published?: string;
  doi?: string;
  pdfUrl?: string;
};

function metaAll(doc: Document, name: string): string[] {
  return [...doc.querySelectorAll('meta')]
    .filter((m) => (m.getAttribute('name') ?? m.getAttribute('property') ?? '').toLowerCase() === name)
    .map((m) => (m.getAttribute('content') ?? '').trim())
    .filter(Boolean);
}

const meta = (doc: Document, ...names: string[]) => {
  for (const n of names) {
    const v = metaAll(doc, n)[0];
    if (v) return v;
  }
  return undefined;
};

export function resolveUrl(url: string, baseUrl?: string): string | undefined {
  try {
    return new URL(url, baseUrl).toString();
  } catch {
    return undefined;
  }
}

export function extractMetadata(doc: Document, baseUrl?: string): HtmlMetadata {
  const pdf = meta(doc, 'citation_pdf_url');
  return {
    title:
      meta(doc, 'citation_title', 'og:title') ?? (doc.title.trim() || undefined),
    authors: metaAll(doc, 'citation_author'),
    journal: meta(doc, 'citation_journal_title'),
    published: meta(doc, 'citation_publication_date', 'citation_date'),
    doi: meta(doc, 'citation_doi'),
    pdfUrl: pdf ? resolveUrl(pdf, baseUrl) : undefined,
  };
}
