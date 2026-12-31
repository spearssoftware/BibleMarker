/**
 * App mode helpers
 *
 * Labels and the `switchMode` action; effective-mode resolution lives in
 * `effectiveMode.ts` (re-exported here) and treats an unseeded mode as Read.
 * Discover is a panel that comes with the text, not a mode; the `discovery-enabled`
 * kill switch removes it everywhere.
 */

import { useAppModeStore, type AppMode } from '@/stores/appModeStore';
import { getDiscoveryEnabled, useDiscoveryEnabled } from '@/lib/discovery-config';
import { usePanelStore, type PanelType } from '@/stores/panelStore';
import { usePlanPageStore } from '@/stores/planPageStore';
import { useDiscoveryStore } from '@/stores/discoveryStore';
import { useDiscoveryPrefsStore } from '@/stores/discoveryPrefsStore';
import { useAnnotationStore } from '@/stores/annotationStore';
import { track } from '@/lib/telemetry';
import { getEffectiveMode, useEffectiveMode, useIsStudyMode } from '@/lib/effectiveMode';

export { getEffectiveMode, useEffectiveMode, useIsStudyMode };

export const MODE_LABELS: Record<AppMode, string> = {
  read: 'Read',
  plan: 'Plan',
  study: 'Study',
};

export function modeDescription(mode: AppMode, discoveryEnabled: boolean): string {
  if (mode === 'study') return 'The full inductive toolset: key words, observation lists, chapter titles and analysis.';
  if (mode === 'plan') return "Your reading plan: today's chapters, and what comes next.";
  return discoveryEnabled
    ? 'Read and mark the text. Open Discover for the setting, people, places and commentary.'
    : 'Just the text. Highlight and mark as you go.';
}

export const PANELS_OFFERED: Record<AppMode, readonly PanelType[]> = {
  read: ['keywords', 'settings', 'discovery', 'reference'],
  plan: ['keywords', 'settings', 'discovery', 'reference'],
  study: ['keywords', 'observe', 'analyze', 'reference', 'settings', 'discovery'],
};

/** Whether `mode` offers `panel`. All list 'discovery', but the kill switch removes it everywhere. */
export function panelOffered(mode: AppMode, discoveryEnabled: boolean, panel: PanelType): boolean {
  if (panel === 'discovery' && !discoveryEnabled) return false;
  return PANELS_OFFERED[mode].includes(panel);
}

/** Closes the active panel when `mode` does not offer it. */
export function closeUnofferedPanel(mode: AppMode): void {
  const { activePanel, closePanel } = usePanelStore.getState();
  if (activePanel && !panelOffered(mode, getDiscoveryEnabled(), activePanel)) closePanel();
}

export function commitMode(mode: AppMode): void {
  useAppModeStore.getState().setMode(mode);
  track('mode_chosen', { feature: `mode_${mode}` });
}

export type VerseMenuItem = 'heading' | 'note' | 'observation' | 'time' | 'crossRefs' | 'originalLanguage';

const VERSE_MENU_ITEMS: Record<AppMode, ReadonlySet<VerseMenuItem>> = {
  read: new Set(['note', 'crossRefs', 'originalLanguage']),
  plan: new Set(['note', 'crossRefs', 'originalLanguage']),
  study: new Set(['heading', 'note', 'observation', 'time', 'crossRefs', 'originalLanguage']),
};

/** `mode` is the effective mode. */
export function verseMenuItems(mode: AppMode): ReadonlySet<VerseMenuItem> {
  return VERSE_MENU_ITEMS[mode];
}

/** `mode` is the effective mode. Study always shows verse numbers: its verse menu holds the study actions. */
export function verseNumbersVisible(mode: AppMode, showVerseNumbers: boolean): boolean {
  return mode === 'study' || showVerseNumbers;
}

/**
 * `mode` is the effective mode. Read or Plan with one translation (or none resolved
 * yet) drops the band, unless it shows an error or the fallback notice. Loading does
 * not bring the band back: every uncached chapter loads, so it would flash in
 * and out on each chapter turn and shift the text.
 */
export function translationBandVisible(mode: AppMode, translationCount: number, hasError: boolean): boolean {
  return mode === 'study' || translationCount > 1 || hasError;
}

/** `mode` is the effective mode. Study's top bar stays, for its tools. */
export function topBarCanHide(mode: AppMode): boolean {
  return mode !== 'study';
}

/** `mode` is the effective mode. Only Study has enough tools to need a bar. */
export function bottomBarVisible(mode: AppMode): boolean {
  return mode === 'study';
}

export function useBottomBarVisible(): boolean {
  return bottomBarVisible(useEffectiveMode());
}

/** Whether a closed panel leaves a handle that opens Discover. Study opens it from the tool bar. */
export function discoverHandleOffered(mode: AppMode, discoveryEnabled: boolean): boolean {
  return mode !== 'study' && discoveryEnabled;
}

/** Whether Plan mode is on its own page, which covers the text. */
export function usePlanPageShowing(): boolean {
  const inPlanMode = useEffectiveMode() === 'plan';
  return usePlanPageStore(s => s.open) && inPlanMode;
}

/** Drops the lens and the selected words, whose menu would otherwise stay up over whatever comes next. */
function clearTextTools(): void {
  useDiscoveryStore.getState().setLens(null);
  useAnnotationStore.getState().clearSelection();
  window.getSelection()?.removeAllRanges();
}

/** Brings up the plan page in Plan mode, on today's reading. Panels belong to the text it covers. */
export function showPlanPage(): void {
  usePanelStore.getState().closePanel();
  clearTextTools();
  usePlanPageStore.getState().show();
}

export function useDiscoverHandleOffered(): boolean {
  const offered = discoverHandleOffered(useEffectiveMode(), useDiscoveryEnabled());
  return !usePlanPageShowing() && offered;
}

export function switchMode(mode: AppMode): void {
  const previous = getEffectiveMode();
  // Choosing Plan again while reading is the way back to its page.
  if (mode === 'plan') showPlanPage();
  if (mode === previous) return;

  (document.activeElement as HTMLElement | null)?.blur();

  const { activePanel, closePanel } = usePanelStore.getState();
  // The Key Words panel renders a different editor in Study, so it must not
  // morph mid-edit when the switch crosses that boundary.
  const crossesStudy = (previous === 'study') !== (mode === 'study');
  if (
    activePanel &&
    (!panelOffered(mode, getDiscoveryEnabled(), activePanel) || (crossesStudy && activePanel === 'keywords'))
  ) {
    closePanel();
  }

  clearTextTools();
  commitMode(mode);
}

/** The Welcome screen's choice. A device with no stored mode has Read as its effective mode, so `switchMode('read')` would return early. */
export function chooseInitialMode(mode: AppMode): void {
  const store = useAppModeStore.getState();
  if (store.mode === null) {
    commitMode(mode);
    store.setModesBannerPending(false);
    return;
  }
  switchMode(mode);
  store.setModesBannerPending(false);
}

// In Read on a wide layout, whether Discover is open carries over to the next launch.
function rememberDiscoverPanel(open: boolean): void {
  if (usePanelStore.getState().orientation === 'horizontal' && getEffectiveMode() === 'read') {
    useDiscoveryPrefsStore.getState().setDiscoverPanelOpen(open);
  }
}

export function openDiscoverPanel(): void {
  usePanelStore.getState().openPanel('discovery');
  rememberDiscoverPanel(true);
}

/** The Study tool bar's Discover tab. */
export function toggleDiscoverPanel(): void {
  const { activePanel, isCollapsed, closePanel, setCollapsed } = usePanelStore.getState();
  if (activePanel !== 'discovery') {
    openDiscoverPanel();
  } else if (isCollapsed) {
    setCollapsed(false);
  } else {
    closePanel();
  }
}

/** The user closed the active panel (header close, or a keyword saved while unpinned). */
export function closePanelFromUser(): void {
  const { activePanel: closing, returnPanel, orientation, closePanel } = usePanelStore.getState();
  closePanel();
  if (closing === 'discovery') {
    rememberDiscoverPanel(false);
    return;
  }
  const mode = getEffectiveMode();
  if (mode === 'study' || !getDiscoveryEnabled()) return;
  const openByChoice = mode === 'read' && orientation === 'horizontal' && useDiscoveryPrefsStore.getState().discoverPanelOpen;
  if (returnPanel === 'discovery' || openByChoice) {
    usePanelStore.getState().openPanel('discovery');
  }
}
