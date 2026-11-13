/** US dollars per 1,000 characters (gpt-4o-mini-tts estimate). */
export const TTS_USD_PER_1K_CHARS = 0.015;

export const SAMPLE_PAPER_CHARS = 40000;

export const estimateCost = (chars: number): number => (chars / 1000) * TTS_USD_PER_1K_CHARS;
