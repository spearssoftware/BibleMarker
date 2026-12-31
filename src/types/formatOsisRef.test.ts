import { describe, expect, it } from 'vitest';
import { formatOsisRef } from '@/types';

describe('formatOsisRef', () => {
  it.each([
    ['Phil.4.13', 'Philippians 4:13'],
    ['John.15', 'John 15'],
    ['Phil.4.13–Phil.4.15', 'Philippians 4:13–15'],
    ['Phil.4.13-Phil.4.15', 'Philippians 4:13–15'],
    ['Phil.4.13–Phil.4.13', 'Philippians 4:13'],
    ['Gen.1.1–Gen.2.3', 'Genesis 1:1–2:3'],
    ['1Cor.13.4', '1 Corinthians 13:4'],
    ['Jude.1.25–Rev.1.2', 'Jude 1:25–Revelation 1:2'],
    ['not a reference', 'not a reference'],
  ])('writes %s as %s', (ref, text) => {
    expect(formatOsisRef(ref)).toBe(text);
  });

  it('leaves the book out where a heading names it', () => {
    expect(formatOsisRef('Phil.4.13–Phil.4.15', { withBook: false })).toBe('4:13–15');
  });
});
