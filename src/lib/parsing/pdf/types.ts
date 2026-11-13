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

/**
 * A figure/table caption found in the text; `bbox` is the caption paragraph's box on its page.
 * `blockId` is the figure/table block's final ID: resolve the block by it. `sectionIndex` is the
 * depth-first section index (the number in the `s<i>` section ID), NOT an index into the
 * top-level `sections` array; `blockIndex` is the block's index within that section.
 */
export type CaptionHit = {
  kind: 'figure' | 'table';
  blockId: string;
  label: string;
  caption: string;
  pageNumber: number;
  bbox: { x: number; y: number; w: number; h: number };
  sectionIndex: number;
  blockIndex: number;
};
