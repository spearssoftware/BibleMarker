/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { WelcomeScreen } from '../WelcomeScreen';
import { getPreferences, updatePreferences } from '@/lib/database';
import { DEFAULT_FLAGS, FLAG_KEYS } from '@/lib/feature-flags';
import { useAppModeStore } from '@/stores/appModeStore';
import { useFeatureFlagsStore } from '@/stores/featureFlagsStore';
import { DEFAULT_MARKING_PREFERENCES } from '@/types';

vi.mock('@/lib/database', () => ({
  getPreferences: vi.fn(),
  updatePreferences: vi.fn().mockResolvedValue(undefined),
}));

function setDiscoveryFlag(enabled: boolean) {
  useFeatureFlagsStore.setState({
    flags: { ...DEFAULT_FLAGS, [FLAG_KEYS.discoveryEnabled]: enabled },
  });
}

function renderWelcome() {
  const onComplete = vi.fn();
  const onStartTour = vi.fn();
  const view = render(<WelcomeScreen onComplete={onComplete} onStartTour={onStartTour} />);
  return { ...view, onComplete, onStartTour };
}

beforeEach(() => {
  vi.mocked(getPreferences).mockResolvedValue({
    id: 'main',
    marking: DEFAULT_MARKING_PREFERENCES,
    fontSize: 'base',
    theme: 'auto',
    onboarding: { hasSeenWelcome: false, hasCompletedTour: false, dismissedTooltips: [] },
  });
  setDiscoveryFlag(true);
  useAppModeStore.setState({ mode: null, modesBannerPending: false });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('WelcomeScreen', () => {
  it('asks how to start with the three modes, the helper line and an accessible dialog', () => {
    renderWelcome();

    expect(screen.getByRole('dialog', { name: 'Welcome to BibleMarker' }).getAttribute('aria-modal')).toBe('true');
    expect(screen.getByText('Read and study the Bible, and mark it as you go.')).toBeTruthy();
    expect(screen.getByText('How do you want to start?')).toBeTruthy();
    expect(screen.getAllByRole('radio').map(radio => radio.textContent)).toEqual([
      'ReadRead and mark the text. Open Discover for the setting, people, places and commentary.',
      "PlanYour reading plan: today's chapters, and what comes next.",
      'StudyThe full inductive toolset: key words, observation lists, chapter titles and analysis.',
    ]);
    expect(screen.getByText('You can switch any time from the top bar.')).toBeTruthy();
    expect(screen.queryByText('Key Features')).toBeNull();
    expect(screen.queryByText('Quick Tips')).toBeNull();
  });

  it('disables both buttons until a mode is chosen', () => {
    renderWelcome();
    const getStarted = screen.getByRole('button', { name: 'Get Started' }) as HTMLButtonElement;
    const takeTour = screen.getByRole('button', { name: 'Take Tour' }) as HTMLButtonElement;
    expect(getStarted.disabled).toBe(true);
    expect(takeTour.disabled).toBe(true);

    fireEvent.click(screen.getByRole('radio', { name: /^Read/ }));

    expect(getStarted.disabled).toBe(false);
    expect(takeTour.disabled).toBe(false);
    expect(screen.getByRole('radio', { name: /^Read/ }).getAttribute('aria-checked')).toBe('true');
  });

  it.each([
    ['Read', 'read'],
    ['Plan', 'plan'],
    ['Study', 'study'],
  ] as const)('choosing %s then Get Started sets the mode and completes', async (label, mode) => {
    const { onComplete, onStartTour } = renderWelcome();

    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${label}`) }));
    fireEvent.click(screen.getByRole('button', { name: 'Get Started' }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(useAppModeStore.getState().mode).toBe(mode);
    expect(updatePreferences).toHaveBeenCalledWith({
      onboarding: expect.objectContaining({ hasSeenWelcome: true }),
    });
    expect(onStartTour).not.toHaveBeenCalled();
  });

  it('Take Tour sets the mode and starts the tour', async () => {
    const { onComplete, onStartTour } = renderWelcome();

    fireEvent.click(screen.getByRole('radio', { name: /^Study/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Take Tour' }));

    await waitFor(() => expect(onStartTour).toHaveBeenCalledTimes(1));
    expect(useAppModeStore.getState().mode).toBe('study');
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('stays open when the backdrop is clicked with a mode selected', () => {
    const { container, onComplete, onStartTour } = renderWelcome();
    fireEvent.click(screen.getByRole('radio', { name: /^Study/ }));

    const backdrop = container.querySelector('.backdrop-overlay');
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop!);

    expect(onComplete).not.toHaveBeenCalled();
    expect(onStartTour).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Welcome to BibleMarker' })).toBeTruthy();
  });

  it('still continues when saving the preference fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(updatePreferences).mockRejectedValueOnce(new Error('disk full'));
    const { onComplete } = renderWelcome();

    fireEvent.click(screen.getByRole('radio', { name: /^Read/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Get Started' }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(console.error).toHaveBeenCalled();
  });

  it('moves focus to the first card on open and keeps one card in the tab order', () => {
    renderWelcome();
    const radios = screen.getAllByRole('radio');

    expect(document.activeElement).toBe(radios[0]);
    expect(radios.map(radio => radio.tabIndex)).toEqual([0, -1, -1]);
  });

  it('focuses the preselected card on open', () => {
    useAppModeStore.setState({ mode: 'study' });
    renderWelcome();
    const radios = screen.getAllByRole('radio');

    expect(document.activeElement).toBe(radios[2]);
    expect(radios.map(radio => radio.tabIndex)).toEqual([-1, -1, 0]);
  });

  it('moves selection and focus with the arrow keys, wrapping at the ends', () => {
    renderWelcome();
    const [read, plan, study] = screen.getAllByRole('radio');

    fireEvent.keyDown(read, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(plan);
    expect(plan.getAttribute('aria-checked')).toBe('true');
    expect(plan.tabIndex).toBe(0);
    expect(read.tabIndex).toBe(-1);

    fireEvent.keyDown(plan, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(study);

    fireEvent.keyDown(study, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(read);
    expect(read.getAttribute('aria-checked')).toBe('true');

    fireEvent.keyDown(read, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(study);

    fireEvent.keyDown(study, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(plan);
  });

  it('keeps Tab inside the dialog', () => {
    renderWelcome();
    useAppModeStore.setState({ mode: 'study' });
    fireEvent.click(screen.getAllByRole('radio')[0]);
    const takeTour = screen.getByRole('button', { name: 'Take Tour' });
    takeTour.focus();

    fireEvent.keyDown(takeTour, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getAllByRole('radio')[0]);

    fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(takeTour);
  });

  it('does not dismiss on Escape', () => {
    const { onComplete, onStartTour } = renderWelcome();
    fireEvent.click(screen.getByRole('radio', { name: /^Read/ }));

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    expect(onComplete).not.toHaveBeenCalled();
    expect(onStartTour).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Welcome to BibleMarker' })).toBeTruthy();
  });

  it('ties the disabled buttons to a screen-reader hint', () => {
    renderWelcome();
    const getStarted = screen.getByRole('button', { name: 'Get Started' });

    expect(getStarted.getAttribute('aria-describedby')).toBe('welcome-hint');
    expect(document.getElementById('welcome-hint')?.textContent).toBe('Choose a mode to continue');
  });

  it('offers all three, naming Discover only while the kill switch is on', () => {
    renderWelcome();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: /^Read/ }).textContent).toContain('Open Discover');

    act(() => setDiscoveryFlag(false));
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: /^Read/ }).textContent).not.toContain('Discover');
  });

  it('preselects a stored mode', () => {
    useAppModeStore.setState({ mode: 'study' });
    renderWelcome();

    expect(screen.getByRole('radio', { name: /^Study/ }).getAttribute('aria-checked')).toBe('true');
    expect((screen.getByRole('button', { name: 'Take Tour' }) as HTMLButtonElement).disabled).toBe(false);
  });
});
