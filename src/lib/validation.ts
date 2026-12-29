/**
 * Data Validation Utilities
 * 
 * Provides schema validation for all data types before saving to IndexedDB.
 * Prevents corrupted data and provides graceful error handling.
 */

import type { Annotation, TextAnnotation, SymbolAnnotation, SectionHeading, ChapterTitle, Note } from '@/types';
import type { MarkingPreset } from '@/types';
import type { Study } from '@/types';
import type { MultiTranslationView } from '@/types';
import type { ObservationList } from '@/types';
import type { Place } from '@/types';
import type { Person } from '@/types';
import type { InterpretationEntry } from '@/types';
import type { ApplicationEntry } from '@/types';
import type { Conclusion } from '@/types';
import type { TimeExpression } from '@/types';
import type { EntityNote } from '@/types';
import type { KeywordExclusion } from '@/types';
import type { ReadingPlan, ReadingPlanChapter, ReadingPlanDay } from '@/types';
import { isValidDateString } from './readingPlans/dates';
import { readingPlanChapterId, readingPlanDayId } from './readingPlans/progress';
import type { VerseRef } from '@/types';
import { HIGHLIGHT_COLORS, isKnownSymbolKey } from '@/types';

/** Validation error with details */
export class ValidationError extends Error {
  constructor(
    message: string,
    public field?: string,
    public value?: unknown
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * Validate a verse reference
 */
function validateVerseRef(ref: unknown): ref is VerseRef {
  if (!ref || typeof ref !== 'object') {
    throw new ValidationError('Verse reference must be an object', 'ref', ref);
  }
  const r = ref as VerseRef;
  if (typeof r.book !== 'string' || r.book.trim() === '') {
    throw new ValidationError('Verse reference must have a valid book', 'ref.book', r.book);
  }
  if (typeof r.chapter !== 'number' || r.chapter < 1) {
    throw new ValidationError('Verse reference must have a valid chapter (>= 1)', 'ref.chapter', r.chapter);
  }
  if (typeof r.verse !== 'number' || r.verse < 1) {
    throw new ValidationError('Verse reference must have a valid verse (>= 1)', 'ref.verse', r.verse);
  }
  return true;
}

/**
 * Validate a date (can be Date object or ISO string)
 */
function validateDate(date: unknown, fieldName: string): Date {
  if (date instanceof Date) {
    if (isNaN(date.getTime())) {
      throw new ValidationError(`${fieldName} must be a valid date`, fieldName, date);
    }
    return date;
  }
  if (typeof date === 'string') {
    const parsed = new Date(date);
    if (isNaN(parsed.getTime())) {
      throw new ValidationError(`${fieldName} must be a valid date string`, fieldName, date);
    }
    return parsed;
  }
  throw new ValidationError(`${fieldName} must be a Date or ISO string`, fieldName, date);
}

/**
 * Validate an annotation
 */
export function validateAnnotation(annotation: unknown): Annotation {
  if (!annotation || typeof annotation !== 'object') {
    throw new ValidationError('Annotation must be an object', 'annotation', annotation);
  }
  const a = annotation as Record<string, unknown>;

  // Required fields
  if (typeof a.id !== 'string' || (a.id as string).trim() === '') {
    throw new ValidationError('Annotation must have a valid id', 'id', a.id);
  }
  if (typeof a.moduleId !== 'string' || (a.moduleId as string).trim() === '') {
    throw new ValidationError('Annotation must have a valid moduleId', 'moduleId', a.moduleId);
  }
  if (!['highlight', 'textColor', 'underline', 'symbol'].includes(a.type as string)) {
    throw new ValidationError('Annotation must have a valid type', 'type', a.type);
  }

  // Validate dates
  validateDate(a.createdAt, 'createdAt');
  validateDate(a.updatedAt, 'updatedAt');

  // Type-specific validation
  if (a.type === 'symbol') {
    const symAnn = annotation as SymbolAnnotation;
    validateVerseRef(symAnn.ref);
    if (!symAnn.symbol || !isKnownSymbolKey(symAnn.symbol)) {
      throw new ValidationError('Symbol annotation must have a valid symbol', 'symbol', symAnn.symbol);
    }
    if (!['before', 'after', 'center'].includes(symAnn.position)) {
      throw new ValidationError('Symbol annotation must have a valid position', 'position', symAnn.position);
    }
    if (symAnn.color && !(symAnn.color in HIGHLIGHT_COLORS)) {
      throw new ValidationError('Symbol annotation must have a valid color if provided', 'color', symAnn.color);
    }
  } else {
    const textAnn = annotation as TextAnnotation;
    validateVerseRef(textAnn.startRef);
    validateVerseRef(textAnn.endRef);
    if (!(textAnn.color in HIGHLIGHT_COLORS)) {
      throw new ValidationError('Text annotation must have a valid color', 'color', textAnn.color);
    }
    if (textAnn.type === 'underline' && textAnn.underlineStyle) {
      if (!['solid', 'dashed', 'dotted', 'double', 'wavy'].includes(textAnn.underlineStyle)) {
        throw new ValidationError('Underline annotation must have a valid underline style', 'underlineStyle', textAnn.underlineStyle);
      }
    }
  }

  return annotation as Annotation;
}

/**
 * Validate a section heading
 */
export function validateSectionHeading(heading: unknown): SectionHeading {
  if (!heading || typeof heading !== 'object') {
    throw new ValidationError('Section heading must be an object', 'heading', heading);
  }
  const h = heading as SectionHeading;
  if (typeof h.id !== 'string' || h.id.trim() === '') {
    throw new ValidationError('Section heading must have a valid id', 'id', h.id);
  }
  // moduleId is optional (deprecated - section headings are now translation-agnostic)
  // Keep it for backward compatibility but don't require it
  if (typeof h.title !== 'string' || h.title.trim() === '') {
    throw new ValidationError('Section heading must have a valid title', 'title', h.title);
  }
  validateVerseRef(h.beforeRef);
  if (h.coversUntil) {
    validateVerseRef(h.coversUntil);
  }
  validateDate(h.createdAt, 'createdAt');
  validateDate(h.updatedAt, 'updatedAt');
  return h;
}

/**
 * Validate a chapter title
 */
export function validateChapterTitle(title: unknown): ChapterTitle {
  if (!title || typeof title !== 'object') {
    throw new ValidationError('Chapter title must be an object', 'title', title);
  }
  const t = title as ChapterTitle;
  if (typeof t.id !== 'string' || t.id.trim() === '') {
    throw new ValidationError('Chapter title must have a valid id', 'id', t.id);
  }
  // moduleId is optional (deprecated - chapter titles are now translation-agnostic)
  // Keep it for backward compatibility but don't require it
  if (typeof t.book !== 'string' || t.book.trim() === '') {
    throw new ValidationError('Chapter title must have a valid book', 'book', t.book);
  }
  if (typeof t.chapter !== 'number' || t.chapter < 1) {
    throw new ValidationError('Chapter title must have a valid chapter (>= 1)', 'chapter', t.chapter);
  }
  if (typeof t.title !== 'string' || t.title.trim() === '') {
    throw new ValidationError('Chapter title must have a valid title', 'title', t.title);
  }
  validateDate(t.createdAt, 'createdAt');
  validateDate(t.updatedAt, 'updatedAt');
  return t;
}

/**
 * Validate a note
 */
export function validateNote(note: unknown): Note {
  if (!note || typeof note !== 'object') {
    throw new ValidationError('Note must be an object', 'note', note);
  }
  const n = note as Note;
  if (typeof n.id !== 'string' || n.id.trim() === '') {
    throw new ValidationError('Note must have a valid id', 'id', n.id);
  }
  if (typeof n.moduleId !== 'string' || n.moduleId.trim() === '') {
    throw new ValidationError('Note must have a valid moduleId', 'moduleId', n.moduleId);
  }
  if (typeof n.content !== 'string') {
    throw new ValidationError('Note must have content', 'content', n.content);
  }
  validateVerseRef(n.ref);
  if (n.range) {
    validateVerseRef(n.range.start);
    validateVerseRef(n.range.end);
  }
  validateDate(n.createdAt, 'createdAt');
  validateDate(n.updatedAt, 'updatedAt');
  return n;
}

/**
 * Validate a marking preset
 */
export function validateMarkingPreset(preset: unknown): MarkingPreset {
  if (!preset || typeof preset !== 'object') {
    throw new ValidationError('Marking preset must be an object', 'preset', preset);
  }
  const p = preset as MarkingPreset;
  if (typeof p.id !== 'string' || p.id.trim() === '') {
    throw new ValidationError('Marking preset must have a valid id', 'id', p.id);
  }
  // Must have at least symbol or highlight
  if (!p.symbol && !p.highlight) {
    throw new ValidationError('Marking preset must have at least symbol or highlight', 'preset', preset);
  }
  if (p.symbol && !isKnownSymbolKey(p.symbol)) {
    throw new ValidationError('Marking preset must have a valid symbol if provided', 'symbol', p.symbol);
  }
  if (p.highlight) {
    if (typeof p.highlight !== 'object') {
      throw new ValidationError('Marking preset highlight must be an object', 'highlight', p.highlight);
    }
    if (!['none', 'highlight', 'textColor', 'underline'].includes(p.highlight.style)) {
      throw new ValidationError('Marking preset highlight must have a valid style', 'highlight.style', p.highlight.style);
    }
    if (!(p.highlight.color in HIGHLIGHT_COLORS)) {
      throw new ValidationError('Marking preset highlight must have a valid color', 'highlight.color', p.highlight.color);
    }
  }
  if (!Array.isArray(p.variants)) {
    throw new ValidationError('Marking preset must have variants array', 'variants', p.variants);
  }
  if (typeof p.autoSuggest !== 'boolean') {
    throw new ValidationError('Marking preset must have autoSuggest boolean', 'autoSuggest', p.autoSuggest);
  }
  if (typeof p.usageCount !== 'number' || p.usageCount < 0) {
    throw new ValidationError('Marking preset must have a valid usageCount (>= 0)', 'usageCount', p.usageCount);
  }
  // Validate scope constraints
  if (p.scopes) {
    for (const scope of p.scopes) {
      if (!scope.book) {
        throw new ValidationError('Marking preset scope must have a book', 'scopes', p.scopes);
      }
    }
  }
  validateDate(p.createdAt, 'createdAt');
  validateDate(p.updatedAt, 'updatedAt');
  return p;
}

/**
 * Validate a study
 */
export function validateStudy(study: unknown): Study {
  if (!study || typeof study !== 'object') {
    throw new ValidationError('Study must be an object', 'study', study);
  }
  const s = study as Study;
  if (typeof s.id !== 'string' || s.id.trim() === '') {
    throw new ValidationError('Study must have a valid id', 'id', s.id);
  }
  if (typeof s.name !== 'string' || s.name.trim() === '') {
    throw new ValidationError('Study must have a valid name', 'name', s.name);
  }
  if (typeof s.isActive !== 'boolean') {
    throw new ValidationError('Study must have isActive boolean', 'isActive', s.isActive);
  }
  validateDate(s.createdAt, 'createdAt');
  validateDate(s.updatedAt, 'updatedAt');
  return s;
}

/**
 * Validate a multi-translation view
 */
export function validateMultiTranslationView(view: unknown): MultiTranslationView {
  if (!view || typeof view !== 'object') {
    throw new ValidationError('Multi-translation view must be an object', 'view', view);
  }
  const v = view as MultiTranslationView & { primaryTranslationId?: string };
  if (typeof v.id !== 'string' || v.id.trim() === '') {
    throw new ValidationError('Multi-translation view must have a valid id', 'id', v.id);
  }
  if (!Array.isArray(v.translationIds)) {
    throw new ValidationError('Multi-translation view must have translationIds array', 'translationIds', v.translationIds);
  }
  if (v.translationIds.length > 0 && v.translationIds.length > 3) {
    throw new ValidationError('Multi-translation view must have at most 3 translation IDs', 'translationIds', v.translationIds);
  }
  if (typeof v.syncScrolling !== 'boolean') {
    throw new ValidationError('Multi-translation view must have syncScrolling boolean', 'syncScrolling', v.syncScrolling);
  }
  const { primaryTranslationId: _primaryTranslationId, ...validatedView } = v;
  return validatedView as MultiTranslationView;
}

/**
 * Validate an observation list
 */
export function validateObservationList(list: unknown): ObservationList {
  if (!list || typeof list !== 'object') {
    throw new ValidationError('Observation list must be an object', 'list', list);
  }
  const l = list as ObservationList;
  if (typeof l.id !== 'string' || l.id.trim() === '') {
    throw new ValidationError('Observation list must have a valid id', 'id', l.id);
  }
  if (typeof l.title !== 'string' || l.title.trim() === '') {
    throw new ValidationError('Observation list must have a valid title', 'title', l.title);
  }
  if (typeof l.keyWordId !== 'string' || l.keyWordId.trim() === '') {
    throw new ValidationError('Observation list must have a valid keyWordId', 'keyWordId', l.keyWordId);
  }
  if (!Array.isArray(l.items)) {
    throw new ValidationError('Observation list must have items array', 'items', l.items);
  }
  // Validate items
  for (const item of l.items) {
    if (!item || typeof item !== 'object') {
      throw new ValidationError('Observation list item must be an object', 'item', item);
    }
    const i = item as { id: string; content: string; verseRef: VerseRef; createdAt?: unknown; updatedAt?: unknown };
    if (typeof i.id !== 'string' || i.id.trim() === '') {
      throw new ValidationError('Observation list item must have a valid id', 'item.id', i.id);
    }
    if (typeof i.content !== 'string' || i.content.trim() === '') {
      throw new ValidationError('Observation list item must have valid content', 'item.content', i.content);
    }
    validateVerseRef(i.verseRef);
    if (i.createdAt) validateDate(i.createdAt, 'item.createdAt');
    if (i.updatedAt) validateDate(i.updatedAt, 'item.updatedAt');
  }

  validateDate(l.createdAt, 'createdAt');
  validateDate(l.updatedAt, 'updatedAt');
  return l;
}

/**
 * Validate an interpretation entry
 */
export function validateInterpretation(entry: unknown): InterpretationEntry {
  if (!entry || typeof entry !== 'object') {
    throw new ValidationError('Interpretation entry must be an object', 'entry', entry);
  }
  const e = entry as InterpretationEntry;
  if (typeof e.id !== 'string' || e.id.trim() === '') {
    throw new ValidationError('Interpretation entry must have a valid id', 'id', e.id);
  }
  validateVerseRef(e.verseRef);
  if (e.endVerseRef !== undefined) {
    validateVerseRef(e.endVerseRef);
    if (e.endVerseRef.book !== e.verseRef.book || e.endVerseRef.chapter !== e.verseRef.chapter || e.endVerseRef.verse < e.verseRef.verse) {
      throw new ValidationError('Interpretation entry endVerseRef must be after or equal to verseRef', 'endVerseRef', e.endVerseRef);
    }
  }
  const optionalStringFields = ['meaning', 'authorIntent', 'keyThemes', 'context', 'implications', 'crossReferences', 'questions', 'insights'] as const;
  const eRecord = e as unknown as Record<string, unknown>;
  for (const field of optionalStringFields) {
    const val = eRecord[field];
    if (val !== undefined && typeof val !== 'string') {
      throw new ValidationError(`Interpretation entry ${field} must be a string if provided`, field, val);
    }
  }
  if (e.linkedPresetIds !== undefined) {
    if (!Array.isArray(e.linkedPresetIds)) {
      throw new ValidationError('Interpretation entry linkedPresetIds must be an array if provided', 'linkedPresetIds', e.linkedPresetIds);
    }
    for (const presetId of e.linkedPresetIds) {
      if (typeof presetId !== 'string' || presetId.trim() === '') {
        throw new ValidationError('Interpretation entry linkedPresetIds must contain valid string IDs', 'linkedPresetIds', e.linkedPresetIds);
      }
    }
  }
  if (e.studyId !== undefined && (typeof e.studyId !== 'string' || e.studyId.trim() === '')) {
    throw new ValidationError('Interpretation entry studyId must be a valid string if provided', 'studyId', e.studyId);
  }
  const hasContent = e.meaning?.trim() || e.authorIntent?.trim() || e.keyThemes?.trim() || e.context?.trim() || e.implications?.trim() || e.crossReferences?.trim() || e.questions?.trim() || e.insights?.trim();
  if (!hasContent) {
    throw new ValidationError('Interpretation entry must have at least one field with content', 'entry', e);
  }
  validateDate(e.createdAt, 'createdAt');
  validateDate(e.updatedAt, 'updatedAt');
  return e;
}

/**
 * Validate an application entry
 */
export function validateApplication(entry: unknown): ApplicationEntry {
  if (!entry || typeof entry !== 'object') {
    throw new ValidationError('Application entry must be an object', 'entry', entry);
  }
  const e = entry as ApplicationEntry;
  if (typeof e.id !== 'string' || e.id.trim() === '') {
    throw new ValidationError('Application entry must have a valid id', 'id', e.id);
  }
  validateVerseRef(e.verseRef);
  // All fields are optional, but if present, must be strings
  if (e.teaching !== undefined && typeof e.teaching !== 'string') {
    throw new ValidationError('Application entry teaching must be a string if provided', 'teaching', e.teaching);
  }
  if (e.reproof !== undefined && typeof e.reproof !== 'string') {
    throw new ValidationError('Application entry reproof must be a string if provided', 'reproof', e.reproof);
  }
  if (e.correction !== undefined && typeof e.correction !== 'string') {
    throw new ValidationError('Application entry correction must be a string if provided', 'correction', e.correction);
  }
  if (e.training !== undefined && typeof e.training !== 'string') {
    throw new ValidationError('Application entry training must be a string if provided', 'training', e.training);
  }
  if (e.notes !== undefined && typeof e.notes !== 'string') {
    throw new ValidationError('Application entry notes must be a string if provided', 'notes', e.notes);
  }
  // Validate linkedPresetIds if provided
  if (e.linkedPresetIds !== undefined) {
    if (!Array.isArray(e.linkedPresetIds)) {
      throw new ValidationError('Application entry linkedPresetIds must be an array if provided', 'linkedPresetIds', e.linkedPresetIds);
    }
    for (const presetId of e.linkedPresetIds) {
      if (typeof presetId !== 'string' || presetId.trim() === '') {
        throw new ValidationError('Application entry linkedPresetIds must contain valid string IDs', 'linkedPresetIds', e.linkedPresetIds);
      }
    }
  }
  // At least one field should have content (teaching, reproof, correction, training, or notes)
  const hasContent = e.teaching?.trim() ||
                     e.reproof?.trim() ||
                     e.correction?.trim() ||
                     e.training?.trim() ||
                     e.notes?.trim();
  if (!hasContent) {
    throw new ValidationError('Application entry must have at least one field with content', 'entry', entry);
  }
  validateDate(e.createdAt, 'createdAt');
  validateDate(e.updatedAt, 'updatedAt');
  return e;
}

/**
 * Validate a place entry
 */
export function validatePlace(place: unknown): Place {
  if (!place || typeof place !== 'object') {
    throw new ValidationError('Place must be an object', 'place', place);
  }
  const p = place as Place;
  if (typeof p.id !== 'string' || p.id.trim() === '') {
    throw new ValidationError('Place must have a valid id', 'id', p.id);
  }
  if (typeof p.name !== 'string' || p.name.trim() === '') {
    throw new ValidationError('Place must have a valid name', 'name', p.name);
  }
  validateVerseRef(p.verseRef);
  if (p.notes !== undefined && typeof p.notes !== 'string') {
    throw new ValidationError('Place notes must be a string if provided', 'notes', p.notes);
  }
  if (p.presetId !== undefined && typeof p.presetId !== 'string') {
    throw new ValidationError('Place presetId must be a string if provided', 'presetId', p.presetId);
  }
  if (p.annotationId !== undefined && typeof p.annotationId !== 'string') {
    throw new ValidationError('Place annotationId must be a string if provided', 'annotationId', p.annotationId);
  }
  if (p.latitude !== undefined && typeof p.latitude !== 'number') {
    throw new ValidationError('Place latitude must be a number if provided', 'latitude', p.latitude);
  }
  if (p.longitude !== undefined && typeof p.longitude !== 'number') {
    throw new ValidationError('Place longitude must be a number if provided', 'longitude', p.longitude);
  }
  validateDate(p.createdAt, 'createdAt');
  validateDate(p.updatedAt, 'updatedAt');
  return p;
}

/**
 * Validate a person entry
 */
export function validatePerson(person: unknown): Person {
  if (!person || typeof person !== 'object') {
    throw new ValidationError('Person must be an object', 'person', person);
  }
  const p = person as Person;
  if (typeof p.id !== 'string' || p.id.trim() === '') {
    throw new ValidationError('Person must have a valid id', 'id', p.id);
  }
  if (typeof p.name !== 'string' || p.name.trim() === '') {
    throw new ValidationError('Person must have a valid name', 'name', p.name);
  }
  validateVerseRef(p.verseRef);
  if (p.notes !== undefined && typeof p.notes !== 'string') {
    throw new ValidationError('Person notes must be a string if provided', 'notes', p.notes);
  }
  if (p.presetId !== undefined && typeof p.presetId !== 'string') {
    throw new ValidationError('Person presetId must be a string if provided', 'presetId', p.presetId);
  }
  if (p.annotationId !== undefined && typeof p.annotationId !== 'string') {
    throw new ValidationError('Person annotationId must be a string if provided', 'annotationId', p.annotationId);
  }
  if (p.yearStart !== undefined && typeof p.yearStart !== 'number') {
    throw new ValidationError('Person yearStart must be a number if provided', 'yearStart', p.yearStart);
  }
  if (p.yearStartEra !== undefined && p.yearStartEra !== 'BC' && p.yearStartEra !== 'AD') {
    throw new ValidationError('Person yearStartEra must be BC or AD if provided', 'yearStartEra', p.yearStartEra);
  }
  if (p.yearEnd !== undefined && typeof p.yearEnd !== 'number') {
    throw new ValidationError('Person yearEnd must be a number if provided', 'yearEnd', p.yearEnd);
  }
  if (p.yearEndEra !== undefined && p.yearEndEra !== 'BC' && p.yearEndEra !== 'AD') {
    throw new ValidationError('Person yearEndEra must be BC or AD if provided', 'yearEndEra', p.yearEndEra);
  }
  validateDate(p.createdAt, 'createdAt');
  validateDate(p.updatedAt, 'updatedAt');
  return p;
}

/**
 * Validate a conclusion entry
 */
export function validateConclusion(conclusion: unknown): Conclusion {
  if (!conclusion || typeof conclusion !== 'object') {
    throw new ValidationError('Conclusion must be an object', 'conclusion', conclusion);
  }
  const c = conclusion as Conclusion;
  if (typeof c.id !== 'string' || c.id.trim() === '') {
    throw new ValidationError('Conclusion must have a valid id', 'id', c.id);
  }
  if (typeof c.term !== 'string' || c.term.trim() === '') {
    throw new ValidationError('Conclusion must have a valid term', 'term', c.term);
  }
  validateVerseRef(c.verseRef);
  if (c.notes !== undefined && typeof c.notes !== 'string') {
    throw new ValidationError('Conclusion notes must be a string if provided', 'notes', c.notes);
  }
  if (c.presetId !== undefined && typeof c.presetId !== 'string') {
    throw new ValidationError('Conclusion presetId must be a string if provided', 'presetId', c.presetId);
  }
  if (c.annotationId !== undefined && typeof c.annotationId !== 'string') {
    throw new ValidationError('Conclusion annotationId must be a string if provided', 'annotationId', c.annotationId);
  }
  if (c.flowOrder !== undefined && typeof c.flowOrder !== 'number') {
    throw new ValidationError('Conclusion flowOrder must be a number if provided', 'flowOrder', c.flowOrder);
  }
  validateDate(c.createdAt, 'createdAt');
  validateDate(c.updatedAt, 'updatedAt');
  return c;
}

/**
 * Validate a time expression entry
 */
export function validateTimeExpression(expression: unknown): TimeExpression {
  if (!expression || typeof expression !== 'object') {
    throw new ValidationError('Time expression must be an object', 'expression', expression);
  }
  const t = expression as TimeExpression;
  if (typeof t.id !== 'string' || t.id.trim() === '') {
    throw new ValidationError('Time expression must have a valid id', 'id', t.id);
  }
  if (typeof t.expression !== 'string' || t.expression.trim() === '') {
    throw new ValidationError('Time expression must have a valid expression', 'expression', t.expression);
  }
  validateVerseRef(t.verseRef);
  if (t.notes !== undefined && typeof t.notes !== 'string') {
    throw new ValidationError('Time expression notes must be a string if provided', 'notes', t.notes);
  }
  if (t.presetId !== undefined && typeof t.presetId !== 'string') {
    throw new ValidationError('Time expression presetId must be a string if provided', 'presetId', t.presetId);
  }
  if (t.annotationId !== undefined && typeof t.annotationId !== 'string') {
    throw new ValidationError('Time expression annotationId must be a string if provided', 'annotationId', t.annotationId);
  }
  if (t.studyId !== undefined && (typeof t.studyId !== 'string' || t.studyId.trim() === '')) {
    throw new ValidationError('Time expression studyId must be a valid string if provided', 'studyId', t.studyId);
  }
  if (t.timeOrder !== undefined && typeof t.timeOrder !== 'number') {
    throw new ValidationError('Time expression timeOrder must be a number if provided', 'timeOrder', t.timeOrder);
  }
  if (t.year !== undefined && typeof t.year !== 'number') {
    throw new ValidationError('Time expression year must be a number if provided', 'year', t.year);
  }
  if (t.yearEra !== undefined && t.yearEra !== 'BC' && t.yearEra !== 'AD') {
    throw new ValidationError('Time expression yearEra must be BC or AD if provided', 'yearEra', t.yearEra);
  }
  validateDate(t.createdAt, 'createdAt');
  validateDate(t.updatedAt, 'updatedAt');
  return t;
}

/**
 * Validate an entity note
 */
export function validateEntityNote(note: unknown): EntityNote {
  if (!note || typeof note !== 'object') {
    throw new ValidationError('Entity note must be an object', 'note', note);
  }
  const n = note as EntityNote;
  if (typeof n.id !== 'string' || n.id.trim() === '') {
    throw new ValidationError('Entity note must have a valid id', 'id', n.id);
  }
  if (!['person', 'place', 'event', 'topic'].includes(n.entityType)) {
    throw new ValidationError('Entity note must have a valid entityType', 'entityType', n.entityType);
  }
  if (typeof n.entitySlug !== 'string' || n.entitySlug.trim() === '') {
    throw new ValidationError('Entity note must have a valid entitySlug', 'entitySlug', n.entitySlug);
  }
  if (typeof n.entityName !== 'string' || n.entityName.trim() === '') {
    throw new ValidationError('Entity note must have a valid entityName', 'entityName', n.entityName);
  }
  if (typeof n.content !== 'string') {
    throw new ValidationError('Entity note must have content', 'content', n.content);
  }
  if (n.studyId !== undefined && (typeof n.studyId !== 'string' || n.studyId.trim() === '')) {
    throw new ValidationError('Entity note studyId must be a valid string if provided', 'studyId', n.studyId);
  }
  validateDate(n.createdAt, 'createdAt');
  validateDate(n.updatedAt, 'updatedAt');
  return n;
}

/**
 * Validate a keyword exclusion
 */
export function validateKeywordExclusion(exclusion: unknown): KeywordExclusion {
  if (!exclusion || typeof exclusion !== 'object') {
    throw new ValidationError('Keyword exclusion must be an object', 'exclusion', exclusion);
  }
  const k = exclusion as KeywordExclusion;
  if (typeof k.id !== 'string' || k.id.trim() === '') {
    throw new ValidationError('Keyword exclusion must have a valid id', 'id', k.id);
  }
  if (typeof k.presetId !== 'string' || k.presetId.trim() === '') {
    throw new ValidationError('Keyword exclusion must have a valid presetId', 'presetId', k.presetId);
  }
  if (typeof k.book !== 'string' || k.book.trim() === '') {
    throw new ValidationError('Keyword exclusion must have a valid book', 'book', k.book);
  }
  if (typeof k.chapter !== 'number' || k.chapter < 1) {
    throw new ValidationError('Keyword exclusion must have a valid chapter (>= 1)', 'chapter', k.chapter);
  }
  if (typeof k.verse !== 'number' || k.verse < 1) {
    throw new ValidationError('Keyword exclusion must have a valid verse (>= 1)', 'verse', k.verse);
  }
  if (typeof k.matchedText !== 'string' || k.matchedText.trim() === '') {
    throw new ValidationError('Keyword exclusion must have valid matchedText', 'matchedText', k.matchedText);
  }
  if (k.startOffset !== undefined && typeof k.startOffset !== 'number') {
    throw new ValidationError('Keyword exclusion startOffset must be a number if provided', 'startOffset', k.startOffset);
  }
  if (k.studyId !== undefined && (typeof k.studyId !== 'string' || k.studyId.trim() === '')) {
    throw new ValidationError('Keyword exclusion studyId must be a valid string if provided', 'studyId', k.studyId);
  }
  validateDate(k.createdAt, 'createdAt');
  validateDate(k.updatedAt, 'updatedAt');
  return k;
}

/**
 * Validate a reading plan. Unknown scope kinds and schedule versions are accepted:
 * they are plans written by a newer version, kept so they sync and back up intact.
 */
export function validateReadingPlan(plan: unknown): ReadingPlan {
  if (!plan || typeof plan !== 'object') {
    throw new ValidationError('Reading plan must be an object', 'plan', plan);
  }
  const p = plan as ReadingPlan;
  if (typeof p.id !== 'string' || p.id.trim() === '') {
    throw new ValidationError('Reading plan must have a valid id', 'id', p.id);
  }
  if (!p.scope || typeof p.scope !== 'object' || typeof p.scope.kind !== 'string') {
    throw new ValidationError('Reading plan must have a scope with a kind', 'scope', p.scope);
  }
  if (!Number.isInteger(p.days) || p.days < 1) {
    throw new ValidationError('Reading plan days must be a whole number >= 1', 'days', p.days);
  }
  if (!isValidDateString(p.startDate)) {
    throw new ValidationError('Reading plan startDate must be a YYYY-MM-DD date', 'startDate', p.startDate);
  }
  if (typeof p.scheduleVersion !== 'number') {
    throw new ValidationError('Reading plan must have a numeric scheduleVersion', 'scheduleVersion', p.scheduleVersion);
  }
  validateDate(p.createdAt, 'createdAt');
  validateDate(p.updatedAt, 'updatedAt');
  return p;
}

export function validateReadingPlanDay(row: unknown): ReadingPlanDay {
  if (!row || typeof row !== 'object') {
    throw new ValidationError('Reading plan day must be an object', 'row', row);
  }
  const r = row as ReadingPlanDay;
  if (typeof r.planId !== 'string' || r.planId.trim() === '') {
    throw new ValidationError('Reading plan day must have a valid planId', 'planId', r.planId);
  }
  if (!Number.isInteger(r.day) || r.day < 1) {
    throw new ValidationError('Reading plan day must have a day >= 1', 'day', r.day);
  }
  if (r.id !== readingPlanDayId(r.planId, r.day)) {
    throw new ValidationError('Reading plan day id must be {planId}:{day}', 'id', r.id);
  }
  validateDate(r.completedAt, 'completedAt');
  validateDate(r.updatedAt, 'updatedAt');
  return r;
}

export function validateReadingPlanChapter(row: unknown): ReadingPlanChapter {
  if (!row || typeof row !== 'object') {
    throw new ValidationError('Reading plan chapter must be an object', 'row', row);
  }
  const r = row as ReadingPlanChapter;
  if (typeof r.planId !== 'string' || r.planId.trim() === '') {
    throw new ValidationError('Reading plan chapter must have a valid planId', 'planId', r.planId);
  }
  if (typeof r.bookId !== 'string' || r.bookId.trim() === '') {
    throw new ValidationError('Reading plan chapter must have a valid bookId', 'bookId', r.bookId);
  }
  if (!Number.isInteger(r.chapter) || r.chapter < 1) {
    throw new ValidationError('Reading plan chapter must have a chapter >= 1', 'chapter', r.chapter);
  }
  if (r.id !== readingPlanChapterId(r.planId, r)) {
    throw new ValidationError('Reading plan chapter id must be {planId}:{bookId}:{chapter}', 'id', r.id);
  }
  validateDate(r.completedAt, 'completedAt');
  validateDate(r.updatedAt, 'updatedAt');
  return r;
}

/**
 * Validate and sanitize data, converting date strings to Date objects
 */
export function sanitizeData<T>(data: unknown, validator: (data: unknown) => T): T {
  try {
    // Convert date strings to Date objects if needed
    if (data && typeof data === 'object') {
      const sanitized: Record<string, unknown> = { ...(data as Record<string, unknown>) };
      for (const [key, value] of Object.entries(sanitized)) {
        if ((key === 'createdAt' || key === 'updatedAt' || key === 'timestamp' || key === 'cachedAt')) {
          if (typeof value === 'string') {
            const date = new Date(value);
            if (!isNaN(date.getTime())) {
              sanitized[key] = date;
            } else {
              console.warn(`Invalid date string for ${key}: ${value}`);
            }
          } else if (typeof value === 'number') {
            // Handle timestamp numbers
            const date = new Date(value);
            if (!isNaN(date.getTime())) {
              sanitized[key] = date;
            } else {
              console.warn(`Invalid timestamp for ${key}: ${value}`);
            }
          }
          // If value is already a Date object, keep it as is
        }
      }
      return validator(sanitized);
    }
    return validator(data);
  } catch (error) {
    if (error instanceof ValidationError) {
      throw error;
    }
    throw new ValidationError(`Validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Validate an array of items, returning valid items and errors
 */
export function validateArray<T>(
  items: unknown[],
  validator: (item: unknown) => T,
  itemName: string = 'item'
): { valid: T[]; errors: ValidationError[] } {
  const valid: T[] = [];
  const errors: ValidationError[] = [];

  for (let i = 0; i < items.length; i++) {
    try {
      const item = sanitizeData(items[i], validator);
      valid.push(item);
    } catch (error) {
      if (error instanceof ValidationError) {
        errors.push(new ValidationError(`${itemName} at index ${i}: ${error.message}`, error.field, error.value));
      } else {
        errors.push(new ValidationError(`${itemName} at index ${i}: ${error instanceof Error ? error.message : 'Unknown error'}`));
      }
    }
  }

  return { valid, errors };
}
