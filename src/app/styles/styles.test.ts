import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// jsdom does not compute layout or cascade, so these pin the two accessibility rules in the source itself.
const css = (name: string) => readFileSync(resolve(__dirname, name), 'utf8');

describe('global styles', () => {
  it('keeps focused elements clear of the sticky top bar and the player', () => {
    const html = css('global.css').match(/(^|\n)html\s*\{[^}]*\}/)?.[0] ?? '';
    expect(html).toMatch(/scroll-padding-top:\s*calc\(env\(safe-area-inset-top\)\s*\+\s*var\(--topbar-height\)/);
    expect(html).toMatch(/scroll-padding-bottom:\s*var\(--player-height/);
  });

  it('draws the focus ring with a colour that passes 3:1 in the light theme', () => {
    expect(css('global.css')).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--color-focus\)/);
    const light = css('tokens.css').match(/:root\s*\{[^}]*\}/)?.[0] ?? '';
    expect(light).toMatch(/--color-focus:\s*var\(--color-accent-strong\)/);
  });
});
