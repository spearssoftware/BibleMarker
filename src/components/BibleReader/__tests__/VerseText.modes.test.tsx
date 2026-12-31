/** @vitest-environment jsdom */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { VerseText } from '../VerseText';
import { createMarkingPreset, type Verse } from '@/types';
import { useAppModeStore } from '@/stores/appModeStore';
import { useMarkingPresetStore } from '@/stores/markingPresetStore';

vi.mock('@/lib/database', () => ({
  getPreferences: vi.fn(async () => ({})),
  getAllMarkingPresets: vi.fn(async () => []),
  getAllStudies: vi.fn(async () => []),
  getAllKeywordExclusions: vi.fn(async () => []),
}));

afterEach(cleanup);

const verse: Verse = { ref: { book: 'Luke', chapter: 1, verse: 6 }, text: 'They were upright in the eyes of God.' };

describe('VerseText key words by mode', () => {
  it('marks global key words only in Study, and reading marks in every mode', () => {
    useMarkingPresetStore.setState({
      presets: [
        createMarkingPreset({ word: 'God', category: 'identity', highlight: { style: 'highlight', color: 'purple' } }),
        createMarkingPreset({
          word: 'upright',
          highlight: { style: 'highlight', color: 'yellow' },
          scopes: [{ book: 'Luke', chapter: 1 }],
        }),
      ],
    });
    useAppModeStore.setState({ mode: 'read' });
    const { container } = render(<VerseText verse={verse} annotations={[]} />);
    const marked = () => [...container.querySelectorAll('.annotation-text')].map(el => el.textContent);

    expect(marked()).toEqual(['upright']);
    act(() => useAppModeStore.setState({ mode: 'plan' }));
    expect(marked()).toEqual(['upright']);
    act(() => useAppModeStore.setState({ mode: 'study' }));
    expect(marked()).toEqual(['upright', 'God']);
  });
});
