import { allBlocks, type Paper, type Section } from './model';

export type SpeechItem = { blockId: string; sectionId: string; text: string };

const PH = '\uE000';
const SUP = '¹²³⁴⁵⁶⁷⁸⁹⁰';

const BRACKET_CITATION = /\[\s*\d[\d\s,;–-]*\]/g;
const SUPERSCRIPT_CITATION = new RegExp(`[${SUP}](?:[⁻–,]?[${SUP}])*`, 'g');
const PAREN_YEAR = /\([^()]*\b(?:19|20)\d{2}[a-z]?\b[^()]*\)/g;
const PH_RUN = /\uE000(?:\s*[,;]?\s*\uE000)*/g;

export function toSpeakable(text: string): string {
  let s = text.replace(BRACKET_CITATION, PH);
  s = s.replace(SUPERSCRIPT_CITATION, PH);
  s = s.replace(PAREN_YEAR, (m) => (/\bet al\.|[A-Z][a-z]+,/.test(m) ? PH : m));
  s = s.replace(PH_RUN, ' ');

  s = s
    .replace(/\bFigs\./g, 'Figures')
    .replace(/\bFig\./g, 'Figure')
    .replace(/\bet al\.(?=\s*$)/g, 'and colleagues.')
    .replace(/\bet al\./g, 'and colleagues')
    .replace(/\be\.g\./g, 'for example')
    .replace(/\bi\.e\./g, 'that is');

  return s
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,;])(?:\s*[,;])+/g, '$1')
    .replace(/[,;]\s*([.!?:])/g, '$1')
    .trim();
}

const BACK_MATTER =
  /^(references|bibliography|acknowledg(e)?ments?|author contributions|declaration of interests|competing interests|conflicts? of interest|supplementa(l|ry)( information| materials?)?)$/i;

export function isBackMatter(heading: string): boolean {
  const stripped = heading
    .trim()
    .replace(/^(?:\d+(?:\.\d+)*\.?|[IVXLC]+\.|[A-Z]\.)\s*/, '')
    .replace(/[.:]+$/, '')
    .trim();
  return BACK_MATTER.test(stripped);
}

function figureLabel(label: string | undefined, n: number): string {
  return label?.trim() ? label.trim() : `Figure ${n}`;
}

export function buildQueue(paper: Paper, opts: { readCaptions: boolean }): SpeechItem[] {
  const items: SpeechItem[] = [];
  let figureCount = 0;

  const walk = (sections: Section[]) => {
    for (const section of sections) {
      if (isBackMatter(section.heading)) continue;
      let headingPending = true;
      for (const block of section.blocks) {
        let text = '';
        if (block.kind === 'paragraph') {
          text = toSpeakable(block.text);
        } else if (block.kind === 'figure') {
          figureCount += 1;
          if (opts.readCaptions) {
            text = toSpeakable(`${figureLabel(block.label, figureCount)}. ${block.caption}`);
          }
        }
        if (!text) continue;
        if (headingPending) {
          const heading = toSpeakable(section.heading);
          if (heading) text = `${heading.replace(/[.:]+$/, '')}. ${text}`;
          headingPending = false;
        }
        items.push({ blockId: block.id, sectionId: section.id, text });
      }
      if (section.children) walk(section.children);
    }
  };
  walk(paper.sections);
  return items;
}

export function buildSingle(paper: Paper, blockId: string): SpeechItem[] {
  const hit = allBlocks(paper).find(({ block }) => block.id === blockId);
  if (!hit) return [];
  const { block, section } = hit;
  let text = '';
  if (block.kind === 'paragraph') text = toSpeakable(block.text);
  else if (block.kind === 'figure') text = toSpeakable(block.caption);
  if (!text) return [];
  return [{ blockId: block.id, sectionId: section.id, text }];
}

export function splitForTts(text: string, max = 4000): string[] {
  const input = text.trim();
  if (!input) return [];
  const sentences = input.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';

  const flush = () => {
    if (current) chunks.push(current);
    current = '';
  };

  for (let piece of sentences) {
    while (piece.length > max) {
      let cut = piece.lastIndexOf(' ', max);
      if (cut <= 0) cut = max;
      flush();
      chunks.push(piece.slice(0, cut).trimEnd());
      piece = piece.slice(cut).trimStart();
    }
    if (!piece) continue;
    if (!current) current = piece;
    else if (current.length + 1 + piece.length <= max) current += ` ${piece}`;
    else {
      flush();
      current = piece;
    }
  }
  flush();
  return chunks;
}
