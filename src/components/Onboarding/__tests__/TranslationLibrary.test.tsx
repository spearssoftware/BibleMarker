/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { downloadModule } from '@/lib/bible-api';
import { TranslationLibrary } from '../TranslationLibrary';

vi.mock('@/lib/database', () => ({ getPreferences: vi.fn(), updatePreferences: vi.fn() }));
vi.mock('@/lib/bible-api', () => ({
  downloadModule: vi.fn(),
  isModuleDownloaded: vi.fn(async () => false),
  getModuleInfo: (id: string) => ({ abbreviation: id, name: id }),
}));

const onUpdated = vi.fn();

async function clickInstall() {
  render(<TranslationLibrary onContinue={vi.fn()} />);
  await act(async () => {}); // let the installed checks finish
  fireEvent.click(screen.getAllByRole('button', { name: 'Install' })[0]);
}

beforeEach(() => window.addEventListener('translationsUpdated', onUpdated));

afterEach(() => {
  window.removeEventListener('translationsUpdated', onUpdated);
  cleanup();
  vi.clearAllMocks();
});

describe('TranslationLibrary', () => {
  it('tells the rest of the app once a translation is installed', async () => {
    vi.mocked(downloadModule).mockImplementation(async () => {
      expect(onUpdated).not.toHaveBeenCalled();
    });
    await clickInstall();

    await screen.findByText('Installed');
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it('says nothing when the install fails', async () => {
    vi.mocked(downloadModule).mockRejectedValue(new Error('offline'));
    await clickInstall();

    await screen.findByText('offline');
    expect(onUpdated).not.toHaveBeenCalled();
  });
});
