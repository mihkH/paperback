import { useEffect } from 'react';
import { useSettingsStore } from '../features/settings/settingsStore';

/** Mirrors the theme setting onto <html data-theme>. "system" removes it so the media query applies. */
export function useTheme(): void {
  const theme = useSettingsStore((s) => s.theme);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
  }, [theme]);
}
