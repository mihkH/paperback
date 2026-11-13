import type { Extractor } from '../types';
import { arxivExtractor } from './arxiv';
import { biorxivExtractor } from './biorxiv';
import { elsevierExtractor } from './elsevier';
import { frontiersExtractor } from './frontiers';
import { mdpiExtractor } from './mdpi';
import { natureExtractor } from './nature';
import { plosExtractor } from './plos';
import { pmcExtractor } from './pmc';
import { wileyExtractor } from './wiley';

/** Site-specific extractors, tried in order before the generic parser. */
export const EXTRACTORS: Extractor[] = [
  pmcExtractor,
  arxivExtractor,
  natureExtractor,
  elsevierExtractor,
  biorxivExtractor,
  plosExtractor,
  wileyExtractor,
  mdpiExtractor,
  frontiersExtractor,
];
