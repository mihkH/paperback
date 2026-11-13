/**
 * Positioned text as pdf.js reports it, in PDF user space: `x`/`y` is the
 * baseline origin, with `y` increasing upward from the bottom of the page.
 */
export type PdfTextItem = {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fontName: string;
  fontSize: number;
  bold: boolean;
};

export type PdfPageText = { pageNumber: number; width: number; height: number; items: PdfTextItem[] };

/** A figure/table caption found in the text; `bbox` is the caption paragraph's box on its page. */
export type CaptionHit = {
  kind: 'figure' | 'table';
  label: string;
  caption: string;
  pageNumber: number;
  bbox: { x: number; y: number; w: number; h: number };
  sectionIndex: number;
  blockIndex: number;
};
