import { useEffect } from 'react';
import { useSettingsStore } from '../features/settings/settingsStore';

/** Status bar colours: the page grounds from tokens.css. */
const STATUS_BAR = { light: '#eef3ef', dark: '#0b1612' } as const;

/**
 * Mirrors the theme setting onto <html data-theme>. "system" removes it so the media query applies.
 * The theme-color metas follow too: an explicit choice paints both, "system" hands each back to its media query.
 */
export function useTheme(): void {
  const theme = useSettingsStore((s) => s.theme);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;

    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
      const own = (meta.getAttribute('media') ?? '').includes('dark') ? STATUS_BAR.dark : STATUS_BAR.light;
      meta.content = theme === 'system' ? own : STATUS_BAR[theme];
    });
  }, [theme]);
}
