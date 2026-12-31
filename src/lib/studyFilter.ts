/**
 * Study filtering utilities
 *
 * Keywords: global always; when null show global-only; when study show global+study
 * Annotations: when null show default bucket; when study show global+study (hide manual/freeform)
 *
 * Read and Plan are stricter: key words belong to Study, so those modes show only
 * the marks they can make themselves (see `isReadingMark`).
 */

import type { MarkingPreset } from '@/types';
import type { Annotation } from '@/types';

/**
 * True if a preset-less annotation is visible under activeStudyId, based on
 * its own studyId — falling back to the legacy default-bucket rule
 * (`!activeStudyId`) for annotations created before studyId existed, and for
 * those whose study has been deleted. `studyIds` is every study there is; leave
 * it out until they have loaded.
 */
function presetlessAnnotationVisible(
  studyId: string | undefined,
  activeStudyId: string | null,
  studyIds: ReadonlySet<string> | undefined
): boolean {
  const deleted = !!studyId && !!studyIds && !studyIds.has(studyId);
  if (studyId && !deleted) return studyId === activeStudyId;
  return !activeStudyId;
}

/**
 * Filter presets by active study.
 * - Global presets (preset.studyId null/undefined): always visible
 * - When activeStudyId is null: show global only (default study mode)
 * - When activeStudyId is set: show global + study-scoped presets
 */
export function filterPresetsByStudy(
  presets: MarkingPreset[],
  activeStudyId: string | null
): MarkingPreset[] {
  return presets.filter((p) => {
    if (!p.studyId) return true;
    if (!activeStudyId) return false;
    return p.studyId === activeStudyId;
  });
}

/**
 * Infer annotation study from preset when one is set; otherwise from the
 * annotation's own studyId (set at creation time for quick highlights/
 * symbols made without a preset).
 * - With a presetId: study comes from the preset (preset.studyId null = global, always visible)
 * - Without a presetId: study comes from ann.studyId
 *   - ann.studyId set: visible only when it matches activeStudyId
 *   - ann.studyId unset (legacy data predating this field) or of a deleted
 *     study: default-bucket
 *     rule — visible only when activeStudyId is null
 */
export function filterAnnotationsByStudy(
  annotations: Annotation[],
  presetMap: Map<string, MarkingPreset>,
  activeStudyId: string | null,
  studyIds?: ReadonlySet<string>
): Annotation[] {
  return annotations.filter((ann) => {
    const presetId = 'presetId' in ann ? ann.presetId : undefined;

    if (!presetId) {
      return presetlessAnnotationVisible(ann.studyId, activeStudyId, studyIds);
    }

    const preset = presetMap.get(presetId);
    if (!preset) return !activeStudyId;

    return !preset.studyId || preset.studyId === activeStudyId;
  });
}

/**
 * True for a word mark of the kind Read and Plan make ("every one in this
 * chapter"): no study, no symbol, no category, pinned to a single chapter.
 * Marks carry no record of the mode that made them, so this goes by shape. A
 * mark given a symbol, category, study or wider scope in Study is a key word.
 */
export function isReadingMark(preset: MarkingPreset): boolean {
  return (
    !preset.studyId &&
    !preset.symbol &&
    (preset.category ?? 'custom') === 'custom' &&
    preset.scopes?.length === 1 &&
    preset.scopes[0].chapter !== undefined
  );
}

/** The presets that mark text in the current mode. */
export function filterPresetsForMode(
  presets: MarkingPreset[],
  activeStudyId: string | null,
  isStudyMode: boolean
): MarkingPreset[] {
  return isStudyMode ? filterPresetsByStudy(presets, activeStudyId) : presets.filter(isReadingMark);
}

/**
 * The saved annotations to draw in the current mode. Outside Study that leaves
 * out symbols and anything applied from a key word, including one since deleted.
 */
export function filterAnnotationsForMode(
  annotations: Annotation[],
  presetMap: Map<string, MarkingPreset>,
  activeStudyId: string | null,
  isStudyMode: boolean,
  studyIds?: ReadonlySet<string>
): Annotation[] {
  const visible = filterAnnotationsByStudy(annotations, presetMap, activeStudyId, studyIds);
  if (isStudyMode) return visible;
  return visible.filter((ann) => {
    if (ann.type === 'symbol') return false;
    if (!ann.presetId) return true;
    const preset = presetMap.get(ann.presetId);
    return !!preset && isReadingMark(preset);
  });
}
