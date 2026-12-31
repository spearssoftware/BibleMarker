import { describe, expect, it } from 'vitest';
import { HIGHLIGHT_COLORS } from '@/types';
import { contrastRatio, readableInk } from './markInk';

describe('readableInk', () => {
  it.each([
    ['cream', '#f1efe9', 4.5],
    ['dark navy', '#262a35', 4.5],
    ['white in high contrast', '#ffffff', 7],
  ])('makes every mark color readable on %s', (_name, background, minimum) => {
    for (const color of Object.values(HIGHLIGHT_COLORS)) {
      expect(contrastRatio(readableInk(color, background, minimum), background)).toBeGreaterThanOrEqual(minimum);
    }
  });

  it('leaves a color that is already readable alone', () => {
    expect(readableInk('#1f3f77', '#ffffff', 4.5).toLowerCase()).toBe('#1f3f77');
  });
});
