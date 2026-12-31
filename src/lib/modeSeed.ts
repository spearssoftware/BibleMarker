/**
 * Mode seed
 *
 * Picks the starting app mode on a device that has none stored. A device that
 * has not seen the Welcome screen is left alone: the Welcome screen asks. An
 * existing device lands in the mode matching what it had: the old
 * `inductiveToolsEnabled` preference wins, otherwise Study if the user has
 * any marks, notes or study work. Upgrade cases also raise the one-time banner.
 */

import { countRows, type UserPreferences } from '@/lib/database';
import { commitMode } from '@/lib/appMode';
import { useAppModeStore, type AppMode } from '@/stores/appModeStore';

/** Everything a reader could have made before the app had modes. */
const USER_DATA_TABLES = [
  'marking_presets',
  'annotations',
  'notes',
  'section_headings',
  'chapter_titles',
  'studies',
  'observation_lists',
  'time_expressions',
  'places',
  'people',
  'conclusions',
  'interpretations',
  'applications',
  'entity_notes',
];

async function hasUserData(): Promise<boolean> {
  const counts = await Promise.all(USER_DATA_TABLES.map(table => countRows(table).catch(() => 0)));
  return counts.some(count => count > 0);
}

export async function seedAppMode(prefs: UserPreferences): Promise<void> {
  if (useAppModeStore.getState().mode !== null) return;

  if (!prefs.onboarding?.hasSeenWelcome) {
    return;
  }

  let mode: AppMode;
  if (prefs.inductiveToolsEnabled !== undefined) {
    mode = prefs.inductiveToolsEnabled ? 'study' : 'read';
  } else {
    mode = (await hasUserData()) ? 'study' : 'read';
    if (useAppModeStore.getState().mode !== null) return;
  }

  const store = useAppModeStore.getState();
  commitMode(mode);
  store.setModesBannerPending(true);
}
