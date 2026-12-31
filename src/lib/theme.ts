/**
 * Theme Management Utilities
 * 
 * Handles light/dark theme switching with OS preference support.
 */

import { markInkVariables } from '@/lib/markInk';

export type Theme = 'light' | 'dark' | 'auto';
export type ScriptureFont = 'crimson-pro' | 'lora' | 'merriweather' | 'literata';

export const SCRIPTURE_FONT_STACKS: Record<ScriptureFont, string> = {
  'crimson-pro': "'Crimson Pro', Georgia, serif",
  'lora': "'Lora', Georgia, serif",
  'merriweather': "'Merriweather', Georgia, serif",
  'literata': "'Literata', Georgia, serif",
};

export function applyScriptureFont(font: ScriptureFont): void {
  document.documentElement.style.setProperty(
    '--scripture-font-family',
    SCRIPTURE_FONT_STACKS[font]
  );
}

export const SYMBOL_OPACITY_MIN = 0.3;
export const SYMBOL_OPACITY_MAX = 1;
export const SYMBOL_OPACITY_DEFAULT = 0.45;
/** A symbol above the word covers nothing, so it can be stronger. */
export const SYMBOL_OPACITY_DEFAULT_ABOVE = 0.85;

/** The strength in use while the user has not picked one. */
export function defaultSymbolOpacity(position: SymbolPosition): number {
  return position === 'above' ? SYMBOL_OPACITY_DEFAULT_ABOVE : SYMBOL_OPACITY_DEFAULT;
}

export function applySymbolOpacity(opacity: number): void {
  const clamped = Math.min(SYMBOL_OPACITY_MAX, Math.max(SYMBOL_OPACITY_MIN, opacity));
  document.documentElement.style.setProperty('--symbol-opacity', String(clamped));
}

export const SYMBOL_SIZE_MIN = 1.2;
export const SYMBOL_SIZE_MAX = 3.0;
export const SYMBOL_SIZE_DEFAULT = 1.8;

export function applySymbolSize(size: number): void {
  const clamped = Math.min(SYMBOL_SIZE_MAX, Math.max(SYMBOL_SIZE_MIN, size));
  document.documentElement.style.setProperty('--symbol-size', `${clamped}em`);
}

export type SymbolPosition = 'above' | 'behind';
export const SYMBOL_POSITION_DEFAULT: SymbolPosition = 'behind';

export function applySymbolPosition(position: SymbolPosition): void {
  const html = document.documentElement;
  html.classList.toggle('symbol-position-above', position === 'above');
}

/**
 * Get the effective theme (resolves 'auto' to OS preference)
 */
export function getEffectiveTheme(theme: Theme): 'light' | 'dark' {
  if (theme === 'auto') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return theme;
}

/**
 * Apply theme to the document
 */
export function applyTheme(theme: Theme, highContrast: boolean = false): void {
  const effectiveTheme = getEffectiveTheme(theme);
  const html = document.documentElement;
  
  // Remove dark class for light theme (light theme uses :root, no class needed)
  if (effectiveTheme === 'light') {
    html.classList.remove('dark');
  } else {
    // For dark theme, add the dark class
    html.classList.add('dark');
  }
  
  // Add/remove high contrast class
  if (highContrast) {
    html.classList.add('high-contrast');
  } else {
    html.classList.remove('high-contrast');
  }
  
  // Store theme preference in data attribute for CSS access
  html.setAttribute('data-theme', theme);
  html.setAttribute('data-high-contrast', highContrast ? 'true' : 'false');
  
  // Also store in localStorage for synchronous access on page load (prevents flash)
  try {
    localStorage.setItem('theme', theme);
    localStorage.setItem('highContrast', String(highContrast));
  } catch {
    // localStorage might not be available (e.g., in private mode)
  }
  
  // Always set CSS variables directly on the HTML element to ensure they're applied
  // This works around any CSS cascade or caching issues
  // Navy and cream, from the app icon. Keep in step with index.css and index.html.
  // High contrast mode uses stronger colors and higher contrast ratios
  const themeColors = effectiveTheme === 'dark' 
    ? (highContrast ? {
        // High contrast dark theme - maximum contrast
        '--scripture-bg': '#000000',
        '--scripture-surface': '#1a1a1a',
        '--scripture-elevated': '#2a2a2a',
        '--scripture-border': '255 255 255', // #ffffff in RGB format
        '--scripture-separator': '255 255 255',
        '--scripture-overlay-border': '255 255 255',
        '--scripture-text': '#ffffff',
        '--scripture-muted': '#ffffff',
        '--scripture-accent': '#a9c6ff',
        '--scripture-accent-muted': '#cfe0ff',
        '--scripture-on-accent': '#000000',
        '--scripture-error': '#ff5555',
        '--scripture-error-bg': '#4d1f1f',
        '--scripture-error-text': '#ffaaaa',
        '--scripture-warning': '#ffaa00',
        '--scripture-warning-bg': '#4d3f1f',
        '--scripture-warning-text': '#ffcc66',
        '--scripture-success': '#55ff55',
        '--scripture-success-bg': '#1f4d2f',
        '--scripture-success-text': '#aaffaa',
        '--scripture-info': '#a9c6ff',
        '--scripture-info-bg': '#1f2f4d',
        '--scripture-info-text': '#cfe0ff',
        '--scripture-backdrop-opacity': '0.8',
      } : {
        // Standard dark theme - borders (works well with opacity variants)
        // Using RGB format (space-separated) for opacity modifier support
        '--scripture-bg': '#11131a',
        '--scripture-surface': '#1a1d26',
        '--scripture-elevated': '#262a35',
        '--scripture-border': '74 80 96',
        '--scripture-separator': '74 80 96',
        '--scripture-overlay-border': '74 80 96',
        '--scripture-text': '#eceae4',
        '--scripture-muted': '#a6a8b2',
        '--scripture-accent': '#9ab8f2',
        '--scripture-accent-muted': '#b9cdf6',
        '--scripture-on-accent': '#11131a',
        '--scripture-error': '#ff7a70',
        '--scripture-error-bg': '#3f1f20',
        '--scripture-error-text': '#ffb0a8',
        '--scripture-warning': '#ffb340',
        '--scripture-warning-bg': '#3b2d18',
        '--scripture-warning-text': '#ffcf85',
        '--scripture-success': '#5fd68a',
        '--scripture-success-bg': '#183526',
        '--scripture-success-text': '#9be8b6',
        '--scripture-info': '#9ab8f2',
        '--scripture-info-bg': '#1f2b47',
        '--scripture-info-text': '#b9cdf6',
        '--scripture-backdrop-opacity': '0.6',
      })
    : (highContrast ? {
        // High contrast light theme - maximum contrast
        '--scripture-bg': '#ffffff',
        '--scripture-surface': '#ffffff',
        '--scripture-elevated': '#f0f0f0',
        '--scripture-border': '0 0 0', // #000000 in RGB format
        '--scripture-separator': '0 0 0',
        '--scripture-overlay-border': '0 0 0',
        '--scripture-text': '#000000',
        '--scripture-muted': '#000000',
        '--scripture-accent': '#0b2a5c',
        '--scripture-accent-muted': '#061a3b',
        '--scripture-on-accent': '#ffffff',
        '--scripture-error': '#a80000',
        '--scripture-error-bg': '#ffe5e5',
        '--scripture-error-text': '#8a0000',
        '--scripture-warning': '#7a3d00',
        '--scripture-warning-bg': '#fff4e5',
        '--scripture-warning-text': '#6b3500',
        '--scripture-success': '#005f00',
        '--scripture-success-bg': '#e5f9e5',
        '--scripture-success-text': '#005200',
        '--scripture-info': '#0b2a5c',
        '--scripture-info-bg': '#e5f2ff',
        '--scripture-info-text': '#061a3b',
        '--scripture-backdrop-opacity': '0.6',
      } : {
        // Standard light theme
        // Using RGB format (space-separated) for opacity modifier support
        '--scripture-bg': '#fbfaf7',
        '--scripture-surface': '#ffffff',
        '--scripture-elevated': '#f1efe9',
        '--scripture-border': '214 209 199',
        '--scripture-separator': '214 209 199',
        '--scripture-overlay-border': '214 209 199',
        '--scripture-text': '#1c1b19',
        '--scripture-muted': '#69655d',
        '--scripture-accent': '#1f3f77',
        '--scripture-accent-muted': '#16305c',
        '--scripture-on-accent': '#ffffff',
        '--scripture-error': '#c4281c',
        '--scripture-error-bg': '#fbe6e3',
        '--scripture-error-text': '#a31515',
        '--scripture-warning': '#9a5700',
        '--scripture-warning-bg': '#faeeda',
        '--scripture-warning-text': '#7f4700',
        '--scripture-success': '#20763a',
        '--scripture-success-bg': '#e3f3e6',
        '--scripture-success-text': '#1b6331',
        '--scripture-info': '#1f3f77',
        '--scripture-info-bg': '#e4eaf6',
        '--scripture-info-text': '#1f3f77',
        '--scripture-backdrop-opacity': '0.4',
      });
  
  // Apply CSS variables directly to :root (document.documentElement)
  // This ensures they're available for all Tailwind classes
  Object.entries(themeColors).forEach(([key, value]) => {
    document.documentElement.style.setProperty(key, value);
  });
  
  for (const [name, value] of Object.entries(markInkVariables(themeColors['--scripture-elevated'], highContrast ? 7 : 4.5))) {
    document.documentElement.style.setProperty(name, value);
  }
  
  // Force a repaint to ensure CSS variables update
  void html.offsetHeight;
  
}

/**
 * Watch OS theme changes and update when in auto mode
 */
export function watchOSTheme(): () => void {
  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  
  const handleChange = () => {
    // Check if we're still in auto mode by checking the data attribute
    const html = document.documentElement;
    const themeAttr = html.getAttribute('data-theme') as Theme;
    if (themeAttr === 'auto') {
      // Carry High Contrast over: applyTheme defaults it to off.
      applyTheme('auto', html.getAttribute('data-high-contrast') === 'true');
    }
  };
  
  // Modern browsers
  if (mediaQuery.addEventListener) {
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  } 
  // Fallback for older browsers
  else if (mediaQuery.addListener) {
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }
  
  return () => {};
}

/**
 * Initialize theme on app load
 */
export async function initTheme(): Promise<void> {
  try {
    const { getPreferences } = await import('@/lib/database');
    const prefs = await getPreferences();
    const theme = prefs.theme || 'auto';
    const highContrast = prefs.highContrast || false;
    applyTheme(theme, highContrast);
    if (prefs.scriptureFont) {
      applyScriptureFont(prefs.scriptureFont);
    }
    if (typeof prefs.symbolOpacity === 'number') {
      applySymbolOpacity(prefs.symbolOpacity);
    }
    if (typeof prefs.symbolSize === 'number') {
      applySymbolSize(prefs.symbolSize);
    }
    if (prefs.symbolPosition === 'above' || prefs.symbolPosition === 'behind') {
      applySymbolPosition(prefs.symbolPosition);
    }
    
    // Set up OS theme watcher (will only apply if in auto mode)
    watchOSTheme();
  } catch (error) {
    console.error('Error initializing theme:', error);
    // Fallback to auto theme (follows OS)
    applyTheme('auto', false);
  }
}
