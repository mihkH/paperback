import type { Extractor } from '../types';
import { arxivExtractor } from './arxiv';
import { elsevierExtractor } from './elsevier';
import { natureExtractor } from './nature';
import { pmcExtractor } from './pmc';

/** Site-specific extractors, tried in order before the generic parser. */
export const EXTRACTORS: Extractor[] = [pmcExtractor, arxivExtractor, natureExtractor, elsevierExtractor];
