import { useMemo } from 'react';
import { useTheme } from '@/context/ThemeContext';

/** Resolves CSS custom properties to concrete colours (SVG chart attributes cannot use var()). */
export function useCssVars<K extends string>(names: readonly K[]): Record<K, string> {
  const { theme } = useTheme();
  const key = names.join('|');
  return useMemo(() => {
    const styles = getComputedStyle(document.documentElement);
    // `theme` is read so colours are recomputed when it changes.
    void theme;
    return Object.fromEntries(key.split('|').map((n) => [n, styles.getPropertyValue(`--${n}`).trim() || '#888'])) as Record<K, string>;
  }, [theme, key]);
}
