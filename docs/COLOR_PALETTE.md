# Color Palette Documentation

## Overview

This document defines the consistent color palette used throughout the application. All colors are theme-aware and adapt to light/dark mode.

The light theme is warm cream with navy; the dark theme is deep navy with a pale blue accent. The values live in `src/index.css` and `src/lib/theme.ts` (which sets them inline), with the page background repeated in `index.html` so the first paint matches. Change all three together. High contrast has its own two sets in the same files.

Every text and background pair is at least 4.5:1.

## Base Colors

| Variable | Light | Dark | Used for |
|---|---|---|---|
| `scripture-bg` | `#fbfaf7` | `#11131a` | Page background |
| `scripture-surface` | `#ffffff` | `#1a1d26` | Panels, sheets and bars |
| `scripture-elevated` | `#f1efe9` | `#262a35` | Chips, inputs and quiet buttons |
| `scripture-border` | `#d6d1c7` | `#4a5060` | Rules and outlines |
| `scripture-text` | `#1c1b19` | `#eceae4` | Text |
| `scripture-muted` | `#69655d` | `#a6a8b2` | Secondary text and icons |
| `scripture-accent` | `#1f3f77` | `#9ab8f2` | Actions, links and the selected item |
| `scripture-accent-muted` | `#16305c` | `#b9cdf6` | Secondary accent |
| `scripture-on-accent` | `#ffffff` | `#11131a` | Text and icons on accent |

## Semantic Colors

| Variable | Light | Dark | Used for |
|---|---|---|---|
| `scripture-error` | `#c4281c` | `#ff7a70` | Error text and icons |
| `scripture-error-bg` | `#fbe6e3` | `#3f1f20` | Error background |
| `scripture-error-text` | `#a31515` | `#ffb0a8` | Text on that background |
| `scripture-warning` | `#9a5700` | `#ffb340` | Warning text and icons |
| `scripture-warning-bg` | `#faeeda` | `#3b2d18` | Warning background |
| `scripture-warning-text` | `#7f4700` | `#ffcf85` | Text on that background |
| `scripture-success` | `#20763a` | `#5fd68a` | Success text and icons |
| `scripture-success-bg` | `#e3f3e6` | `#183526` | Success background |
| `scripture-success-text` | `#1b6331` | `#9be8b6` | Text on that background |
| `scripture-info` | `#1f3f77` | `#9ab8f2` | Info text and icons |
| `scripture-info-bg` | `#e4eaf6` | `#1f2b47` | Info background |
| `scripture-info-text` | `#1f3f77` | `#b9cdf6` | Text on that background |

## Usage Guidelines

### When to Use Each Color

1. **Base Colors**: Use for UI structure (backgrounds, borders, text)
2. **Accent**: Use for primary actions, links, and interactive elements
3. **Error**: Use for destructive actions, error messages, validation errors
4. **Warning**: Use for warnings, cautionary messages
5. **Success**: Use for success messages, confirmations
6. **Info**: Use for informational messages, tips

### Tailwind Classes

All colors are available as Tailwind classes:

```tsx
// Base colors
bg-scripture-surface
text-scripture-text
border-scripture-border

// Semantic colors
bg-scripture-error
text-scripture-error
bg-scripture-errorBg
text-scripture-errorText

// Same pattern for warning, success, info
```

### Never Use Hardcoded Colors

❌ **Don't:**
- `text-red-600`
- `bg-green-500`
- `text-blue-400`

✅ **Do:**
- `text-scripture-error`
- `bg-scripture-success`
- `text-scripture-info`

## Highlight Colors (Annotations)

Highlight colors are user-selected and stored the same in every theme:
- These are defined in `src/types/annotation.ts`
- Used for text highlighting and annotations
- Highlight bands and swatches show the chosen color as it is
- Where a mark is a line, a symbol or colored text, `markInk()` in `src/lib/markInk.ts` darkens or lightens the color until it is readable on the theme (4.5:1, or 7:1 in high contrast). Symbols are then faded by the Symbol Visibility setting: by default they are a 45% watermark behind the word, or 85% above it, and full strength in high contrast

## Migration Status

Complete. All components use semantic color tokens.
