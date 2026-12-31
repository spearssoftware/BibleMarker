/**
 * Multi-Translation View Component
 * 
 * Displays up to 3 translations side-by-side with synchronized scrolling.
 */

import { PlusIcon } from '@phosphor-icons/react';
import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import React from 'react';
import { useMultiTranslationStore } from '@/stores/multiTranslationStore';
import { useActiveChapterStore } from '@/stores/activeChapterStore';
import { useBibleStore } from '@/stores/bibleStore';
import { useAnnotationStore } from '@/stores/annotationStore';
import { useAnnotations } from '@/hooks/useAnnotations';
import { getAllTranslations, type ApiTranslation, fetchChapter } from '@/lib/bible-api';
import { getChapterAnnotations, getChapterHeadings, getChapterTitle, getChapterNotes } from '@/lib/database';
import { filterAnnotationsForMode } from '@/lib/studyFilter';
import { realignAnnotations } from '@/lib/realignMarks';
import { useInlineDrafts } from '@/hooks/useInlineDrafts';
import { VerseText } from './VerseText';
import { SectionHeadingEditor } from './SectionHeadingEditor';
import { SectionHeadingCreator } from './SectionHeadingCreator';
import { ChapterTitleEditor } from './ChapterTitleEditor';
import { ChapterTitleCreator } from './ChapterTitleCreator';
import { NoteEditor } from './NoteEditor';
import { NoteCreator } from './NoteCreator';
import { VerseNumberMenu } from './VerseNumberMenu';
import { usePlaceStore } from '@/stores/placeStore';
import { useTimeStore } from '@/stores/timeStore';
import { usePeopleStore } from '@/stores/peopleStore';
import { useMarkingPresetStore } from '@/stores/markingPresetStore';
import { useEffectiveStudyId } from '@/lib/effectiveStudy';
import { useStudyStore } from '@/stores/studyStore';
import { getBookById } from '@/types';
import { useCurrentVerseTracker } from '@/hooks/useCurrentVerseTracker';
import { useRestoreReadingPosition } from '@/hooks/useRestoreReadingPosition';
import { useHidingChrome } from '@/hooks/useHidingChrome';
import { useChromeStore } from '@/stores/chromeStore';
import { isRevealTarget, selectionInside } from '@/lib/hidingChrome';
import { useSwipeNavigation } from '@/hooks/useSwipeNavigation';
import { usePanelStore } from '@/stores/panelStore';
import { useTextSelection, type TranslationChapter } from '@/hooks/useTextSelection';
import { useChapterAnalysis } from '@/hooks/useChapterAnalysis';
import { useDiscoveryStore } from '@/stores/discoveryStore';
import { useDiscoveryEnabled } from '@/lib/discovery-config';
import { useDiscoveryHost } from '@/hooks/useDiscoveryHost';
import { getKeywordTapHandler } from '@/lib/keywordTap';
import { useIsStudyMode, useEffectiveMode, openDiscoverPanel, verseMenuItems, verseNumbersVisible, translationBandVisible, topBarCanHide } from '@/lib/appMode';
import { buildCrossRefKeyByVerse } from '@/lib/chapterAnalysis';
import type { ConnectorHit } from '@/lib/chapterAnalysis';
import type { VerseLens } from './VerseText';
import type { Annotation, Chapter, SectionHeading, Note, ChapterTitle } from '@/types';
import { LAYOUT_REKEY_MS } from './layoutConstants';
import { ReaderPlanEndActions } from '@/components/ReadingPlans';
import { useReaderPlans } from '@/hooks/useReaderPlans';

const KJV_FALLBACK_ERROR_PREFIX = 'Showing KJV';
/** Stands in for the top bar's height until NavigationBar publishes it. */
const TOP_CHROME_FALLBACK = 'calc(env(safe-area-inset-top, 0px) + 56px)';

export function MultiTranslationView() {
  const { activeView, loadActiveView, addTranslation, setChaptersByTranslation } = useMultiTranslationStore();
  const setActiveChapterVerses = useActiveChapterStore(state => state.setActiveChapterVerses);
  const { currentBook, currentChapter, currentModuleId, navSelectedVerse, setNavSelectedVerse, nextChapter, previousChapter } = useBibleStore();
  const { fontSize, selection, showVerseNumbers } = useAnnotationStore();
  const [translations, setTranslations] = useState<ApiTranslation[]>([]);
  const [translationChapters, setTranslationChapters] = useState<Map<string, TranslationChapter>>(new Map());
  const [annotationsByTranslation, setAnnotationsByTranslation] = useState<Map<string, Annotation[]>>(new Map());
  
  // Get the primary translation ID (first valid one) for section headings, chapter titles, and notes
  // Fall back to currentModuleId if no active view or if active view has no translations
  // Memoize to prevent unnecessary re-renders - use stringified array to compare by value, not reference
  const translationIdsJoin = activeView?.translationIds?.join(',');
  const primaryTranslationId = useMemo(() => {
    const translationIds = activeView?.translationIds;
    if (!translationIds || translationIds.length === 0) {
      return currentModuleId || null;
    }
    return translationIds[0] || currentModuleId || null;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- translationIdsJoin captures activeView?.translationIds
  }, [translationIdsJoin, currentModuleId]);
  
  const {
    removeAnnotation,
    removeAnnotations,
    createSectionHeading,
    updateSectionHeading,
    removeSectionHeading,
    createChapterTitle,
    updateChapterTitle,
    removeChapterTitle,
    createNote,
    updateNote,
    removeNote,
  } = useAnnotations();
  const { presets } = useMarkingPresetStore();
  const activeStudyId = useEffectiveStudyId();
  const isStudyMode = useIsStudyMode();
  const mode = useEffectiveMode();
  const menuItems = verseMenuItems(mode);
  const numbersVisible = verseNumbersVisible(mode, showVerseNumbers);

  // Discover layer: chapter analysis for the primary translation, the
  // connector / cross-reference lenses, and the tap handlers that open the
  // Discover panel focused on the tapped connector or verse.
  // `useDiscoveryHost` owns the rest of the Discover-layer state (chapter
  // reset, publish, cross-reference passages, confirm, telemetry) so it
  // keeps working while the reader reads even though the panel is usually
  // unmounted.
  const analysis = useChapterAnalysis(currentBook, currentChapter, primaryTranslationId);
  const discoveryEnabled = useDiscoveryEnabled();
  const lens = useDiscoveryStore(s => s.lens);
  const setActivePrompt = useDiscoveryStore(s => s.setActivePrompt);
  const activateCrossRef = useDiscoveryStore(s => s.activateCrossRef);
  const crossRefRows = useDiscoveryStore(s => s.crossRefPassages.rows);
  const laterCrossRefRows = useDiscoveryStore(s => s.laterCrossRefPassages.rows);
  const handleConnectorTap = useCallback((hit: ConnectorHit) => {
    setActivePrompt(hit);
    openDiscoverPanel();
  }, [setActivePrompt]);
  const handleCrossRefTap = useCallback((key: string) => {
    activateCrossRef(key);
    openDiscoverPanel();
  }, [activateCrossRef]);
  // Cross-references are verse-level, so the lens lights the same verse in
  // every translation column (unlike connectors, which are primary-only).
  const crossRefKeyByVerse = useMemo(
    () => buildCrossRefKeyByVerse({ olderRows: crossRefRows, laterRows: laterCrossRefRows }),
    [crossRefRows, laterCrossRefRows]
  );
  const lensFor = (translationId: string, verseNum: number): VerseLens | undefined => {
    if (lens === 'connectors' && analysis) {
      return {
        kind: 'connectors',
        ranges: translationId === primaryTranslationId ? analysis.connectorRangesByVerse.get(verseNum) ?? [] : [],
        onConnectorTap: handleConnectorTap,
      };
    }
    if (lens === 'crossRefs' && crossRefKeyByVerse.size > 0) {
      return { kind: 'crossRefs', crossRefKey: crossRefKeyByVerse.get(verseNum) ?? null, onCrossRefTap: handleCrossRefTap };
    }
    return undefined;
  };
  const translationCount = translationChapters.size;
  const primaryTranslationAbbrev = primaryTranslationId
    ? translationChapters.get(primaryTranslationId)?.translation.abbreviation ?? null
    : null;

  useDiscoveryHost({
    currentBook,
    currentChapter,
    primaryTranslationId,
    analysis,
    translationCount,
    primaryTranslationAbbrev,
    enabled: discoveryEnabled,
  });

  const studies = useStudyStore(s => s.studies);
  const studiesLoaded = useStudyStore(s => s.studiesLoaded);
  const studyIds = useMemo(
    () => (studiesLoaded ? new Set(studies.map(s => s.id)) : undefined),
    [studies, studiesLoaded]
  );

  // Build preset map for annotation filtering
  const presetMap = useMemo(
    () => new Map(presets.map((p) => [p.id, p])),
    [presets]
  );

  // Mirror the loaded chapters into the multi-translation store so
  // cross-translation features (e.g. annotation propagation from the
  // selection menu) can reach them without prop-drilling through the
  // app-level Toolbar.
  useEffect(() => {
    const entries: Record<string, Chapter | null> = {};
    translationChapters.forEach((tc, id) => {
      entries[id] = tc.chapter;
    });
    setChaptersByTranslation(entries);
  }, [translationChapters, setChaptersByTranslation]);

  // Filter annotations by mode and active study (passed to VerseText)
  const filteredAnnotationsByTranslation = useMemo(() => {
    const result = new Map<string, Annotation[]>();
    annotationsByTranslation.forEach((anns, translationId) => {
      result.set(
        translationId,
        realignAnnotations(
          filterAnnotationsForMode(
            anns.filter(ann => {
              const ref = ann.type === 'symbol' ? ann.ref : ann.startRef;
              return ref.book === currentBook && ref.chapter === currentChapter;
            }),
            presetMap,
            activeStudyId,
            isStudyMode,
            studyIds
          ),
          translationChapters.get(translationId)?.chapter?.verses ?? []
        )
      );
    });
    return result;
  }, [annotationsByTranslation, translationChapters, presetMap, activeStudyId, isStudyMode, studyIds, currentBook, currentChapter]);
  const { autoPopulateFromChapter: autoPopulatePlacesFromChapter } = usePlaceStore();
  const { autoPopulateFromChapter: autoPopulateTimeFromChapter } = useTimeStore();
  const { autoPopulateFromChapter: autoPopulatePeopleFromChapter } = usePeopleStore();
  
  const [sectionHeadings, setSectionHeadings] = useState<SectionHeading[]>([]);
  const [loadedChapterTitle, setChapterTitle] = useState<ChapterTitle | null>(null);
  // What was loaded for the last chapter stays in state until this one's arrives,
  // so everything drawn is checked against the chapter on the page.
  const inThisChapter = (ref: { book: string; chapter: number }) =>
    ref.book === currentBook && ref.chapter === currentChapter;
  const chapterTitle = loadedChapterTitle && inThisChapter(loadedChapterTitle) ? loadedChapterTitle : null;
  const [notes, setNotes] = useState<Note[]>([]);
  // Editing state lives here (not in the editor components) because the verse
  // list below re-keys on resize/panel changes, remounting every child. Local
  // editor state would be wiped by that remount — which made the note editor
  // close the instant the on-screen keyboard resized the window on mobile.
  const drafts = useInlineDrafts(currentBook, currentChapter, activeStudyId);
  const creatingChapterTitle = isStudyMode && drafts.isOpen('title');
  const editingProps = (id: string) => ({
    isEditing: drafts.isOpen(`edit:${id}`),
    onEditingChange: (editing: boolean) => (editing ? drafts.start(`edit:${id}`) : drafts.finish(`edit:${id}`)),
    draft: drafts.draftFor(`edit:${id}`),
  });
  const [verseMenuAt, setVerseMenuAt] = useState<{ verseNum: number; translationId: string } | null>(null);
  // The verse number is the only way into its menu, so hiding numbers closes an open menu.
  const [prevNumbersVisible, setPrevNumbersVisible] = useState(numbersVisible);
  if (numbersVisible !== prevNumbersVisible) {
    setPrevNumbersVisible(numbersVisible);
    if (!numbersVisible) setVerseMenuAt(null);
  }
  // Bumped when API configs change (e.g. after sync) to retry failed chapters
  const [configGeneration, setConfigGeneration] = useState(0);
  
  const verseContainerRef = useRef<HTMLDivElement>(null);

  const { handleMouseUp, handleTouchEnd, cancelSelectionCapture } = useTextSelection({
    activeView,
    currentBook,
    currentChapter,
    translationChapters,
    verseContainerRef,
  });

  const { handleTouchStart: swipeTouchStart, handleTouchEnd: swipeTouchEnd } = useSwipeNavigation({
    onSwipeLeft: nextChapter,
    onSwipeRight: previousChapter,
  });

  // Force WebKit to recalculate verse block heights after pane width changes.
  // WebKit doesn't recalc block heights inside absolutely-positioned containers.
  // Re-keying the verse content div forces React to recreate the DOM, giving
  // WebKit a fresh layout pass at the correct width.
  const [layoutKey, setLayoutKey] = useState(0);
  const panelActive = usePanelStore(s => s.activePanel);
  const panelCollapsed = usePanelStore(s => s.isCollapsed);
  const panelDragging = usePanelStore(s => s.isDragging);
  const openPanel = usePanelStore(s => s.openPanel);
  const prevDraggingRef = useRef(false);

  // Re-keying remounts everything inside the verse container, which destroys
  // any open inline editor (note/heading editors and creators) along with the
  // user's unsaved text — on mobile, focusing an editor opens the on-screen
  // keyboard, which fires a resize, which would re-key and kill the editor.
  // Defer bumps while an editor is open and apply them once it closes.
  // Only what is drawn counts: headings are editable in Study alone, a row being
  // edited may be gone, and the chapter title sits outside the re-keyed block.
  const inlineEditorOpen =
    notes.some(n => inThisChapter(n.ref) && drafts.isOpen(`edit:${n.id}`)) ||
    drafts.anyOpen('note') ||
    (isStudyMode && (
      sectionHeadings.some(h => inThisChapter(h.beforeRef) && drafts.isOpen(`edit:${h.id}`)) ||
      drafts.anyOpen('heading')
    ));
  const inlineEditorOpenRef = useRef(false);
  const pendingLayoutBumpRef = useRef(false);
  const bumpLayoutKey = useCallback(() => {
    if (inlineEditorOpenRef.current) {
      pendingLayoutBumpRef.current = true;
      return;
    }
    setLayoutKey(k => k + 1);
  }, []);
  useEffect(() => {
    inlineEditorOpenRef.current = inlineEditorOpen;
    if (!inlineEditorOpen && pendingLayoutBumpRef.current) {
      pendingLayoutBumpRef.current = false;
      const timer = setTimeout(() => setLayoutKey(k => k + 1), 0);
      return () => clearTimeout(timer);
    }
  }, [inlineEditorOpen]);

  // Re-key after panel open/close/collapse (wait for 300ms CSS transition)
  useEffect(() => {
    const timer = setTimeout(bumpLayoutKey, LAYOUT_REKEY_MS);
    return () => clearTimeout(timer);
  }, [panelActive, panelCollapsed, bumpLayoutKey]);

  // Re-key after drag ends (isDragging transitions true → false)
  useEffect(() => {
    if (prevDraggingRef.current && !panelDragging) {
      const timer = setTimeout(bumpLayoutKey, 50);
      return () => clearTimeout(timer);
    }
    prevDraggingRef.current = panelDragging;
  }, [panelDragging, bumpLayoutKey]);

  // Re-key after window resize (debounced). Without this, resizing the
  // desktop window leaves verse block heights stale and the last lines
  // can clip behind the fixed bottom toolbar until a panel is toggled.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onResize = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(bumpLayoutKey, 150);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (timer) clearTimeout(timer);
    };
  }, [bumpLayoutKey]);

  // Track the last book/chapter we loaded to prevent duplicate calls
  const lastLoadedRef = useRef<{ book: string; chapter: number } | null>(null);
  const isLoadingRef = useRef<boolean>(false);
  const pendingLoadRef = useRef<string | null>(null);
  // Each loader numbers its runs. A run that finds a newer one has started was
  // for a chapter the reader has left, and must not put its result on the page.
  const loadRunsRef = useRef({ chapters: 0, annotations: 0, headings: 0, title: 0, notes: 0 });
  const startLoad = useCallback((loader: keyof typeof loadRunsRef.current) => {
    const run = ++loadRunsRef.current[loader];
    return () => loadRunsRef.current[loader] === run;
  }, []);
  // Track which chapters have been auto-populated to avoid doing it multiple times
  const autoPopulatedRef = useRef<Set<string>>(new Set());

  // Load section headings, chapter title, and notes for primary translation
  const loadSectionHeadings = useCallback(async () => {
    const isCurrent = startLoad('headings');
    const headings = await getChapterHeadings(null, currentBook, currentChapter, activeStudyId);
    if (isCurrent()) setSectionHeadings(headings);
  }, [startLoad, currentBook, currentChapter, activeStudyId]);
  
  const loadChapterTitle = useCallback(async () => {
    // Prevent duplicate calls for the same book/chapter
    const key = `${currentBook}-${currentChapter}`;
    
    // Skip if there's already a pending load for this exact book/chapter
    if (pendingLoadRef.current === key) {
      return;
    }
    
    // Mark as pending immediately (synchronously) to prevent duplicate calls
    pendingLoadRef.current = key;
    isLoadingRef.current = true;
    lastLoadedRef.current = { book: currentBook, chapter: currentChapter };
    
    const isCurrent = startLoad('title');
    try {
      const title = await getChapterTitle(null, currentBook, currentChapter, activeStudyId);
      if (isCurrent()) setChapterTitle(title || null);
    } finally {
      isLoadingRef.current = false;
      // Clear pending ref after a brief delay to allow the state update to propagate
      setTimeout(() => {
        if (pendingLoadRef.current === key) {
          pendingLoadRef.current = null;
        }
      }, 50);
    }
  }, [startLoad, currentBook, currentChapter, activeStudyId]);
  
  const loadNotes = useCallback(async () => {
    if (!primaryTranslationId) return;
    const isCurrent = startLoad('notes');
    const notesData = await getChapterNotes(primaryTranslationId, currentBook, currentChapter);
    if (isCurrent()) setNotes(notesData);
  }, [startLoad, primaryTranslationId, currentBook, currentChapter]);

  const loadAnnotations = useCallback(async () => {
    if (!activeView) return;
    const isCurrent = startLoad('annotations');
    const newAnnotations = new Map<string, Annotation[]>();
    for (const translationId of activeView.translationIds) {
      try {
        const annotations = await getChapterAnnotations(translationId, currentBook, currentChapter);
        newAnnotations.set(translationId, annotations);
      } catch (error) {
        console.error(`Failed to load annotations for ${translationId}:`, error);
        newAnnotations.set(translationId, []);
      }
    }
    if (isCurrent()) setAnnotationsByTranslation(newAnnotations);
  }, [startLoad, activeView, currentBook, currentChapter]);

  // Outside Study: a tap opens the mark in Key Words, never an inductive panel or a new list.
  const handleKeywordTap = getKeywordTapHandler(isStudyMode);

  // Helper functions
  function getHeadingBefore(verseNum: number): SectionHeading | undefined {
    return sectionHeadings.find(h => inThisChapter(h.beforeRef) && h.beforeRef.verse === verseNum);
  }
  
  function getVerseNotes(verseNum: number): Note[] {
    return notes.filter(note => {
      if (!inThisChapter(note.ref)) return false;
      if (note.range) {
        return verseNum >= note.range.start.verse && verseNum <= note.range.end.verse;
      }
      return note.ref.verse === verseNum;
    });
  }

  const loadTranslations = async () => {
    const all = await getAllTranslations();
    setTranslations(all);
  };

  const loadChapters = async () => {
    if (!activeView || translations.length === 0) return;
    const isCurrent = startLoad('chapters');

    // Publish verse text for the primary translation so ChapterAtAGlance can
    // do keyword matching without an extra API call. No-ops for any other
    // translation column.
    const publishPrimaryVerses = (translationId: string, chapter: Chapter) => {
      if (translationId !== primaryTranslationId) return;
      setActiveChapterVerses(
        translationId,
        currentBook,
        currentChapter,
        chapter.verses.map(v => ({ ref: v.ref, text: v.text }))
      );
    };

    // Auto-populate places, people and time expressions for keywords found in
    // this chapter: once per chapter and study, from the primary translation.
    // The study is part of the key because it decides which keywords apply.
    const autoPopulatePrimary = (translationId: string) => {
      if (translationId !== primaryTranslationId) return;
      const autoPopulateKey = `${currentBook}:${currentChapter}:${translationId}:${activeStudyId ?? ''}`;
      if (autoPopulatedRef.current.has(autoPopulateKey)) return;
      autoPopulatedRef.current.add(autoPopulateKey);
      // Run in background - don't block UI
      Promise.all([
        autoPopulatePlacesFromChapter(currentBook, currentChapter, translationId),
        autoPopulateTimeFromChapter(currentBook, currentChapter, translationId),
        autoPopulatePeopleFromChapter(currentBook, currentChapter, translationId),
      ]).catch(error => {
        console.error('[MultiTranslationView] Auto-populate failed:', error);
      });
    };

    const newChapters = new Map<string, TranslationChapter>();

    // Initialize all translations with loading state
    for (const translationId of activeView.translationIds) {
      const translation = translations.find(t => t.id === translationId);
      if (!translation) continue;

      // Check if we already have this chapter loaded for this book/chapter
      // Re-fetch if there was an error (e.g., fallback was used, API keys weren't ready)
      const existing = translationChapters.get(translationId);
      if (existing?.chapter && !existing.error &&
          existing.chapter.book === currentBook &&
          existing.chapter.chapter === currentChapter) {
        newChapters.set(translationId, existing);
        // Republish for the primary translation even on this fast path — the primary can change
        // to an already-loaded column (e.g. reordering translations), and without this
        // activeChapterStore would keep showing the *previous* primary's verses. setActiveChapterVerses
        // itself no-ops when nothing actually changed, so no need to check here.
        publishPrimaryVerses(translationId, existing.chapter);
        // A study or mode change re-runs this loader without a fetch; the
        // newly applicable keywords still need populating.
        autoPopulatePrimary(translationId);
        continue;
      }

      // Set loading state
      newChapters.set(translationId, {
        translation,
        chapter: null,
        isLoading: true,
        error: null,
      });
    }

    setTranslationChapters(new Map(newChapters));

    // Load chapters sequentially to avoid overwhelming browser resources
    // Add a small delay between requests to prevent net::insufficient_resources errors
    for (const translationId of activeView.translationIds) {
      const translation = translations.find(t => t.id === translationId);
      if (!translation) continue;

      // Skip if already loaded
      if (newChapters.get(translationId)?.chapter) continue;

      try {
        const chapter = await fetchChapter(translationId, currentBook, currentChapter);
        if (!isCurrent()) return;
        newChapters.set(translationId, {
          translation,
          chapter,
          isLoading: false,
          error: null,
        });
        setTranslationChapters(new Map(newChapters));

        publishPrimaryVerses(translationId, chapter);

        autoPopulatePrimary(translationId);
      } catch (error) {
        if (!isCurrent()) return;
        // Try KJV as fallback (free, no API key required)
        const FALLBACK_TRANSLATION = 'kjv';
        if (translationId.toLowerCase() !== FALLBACK_TRANSLATION) {
          try {
            const fallbackChapter = await fetchChapter(FALLBACK_TRANSLATION, currentBook, currentChapter);
            if (!isCurrent()) return;
            console.warn(`[MultiTranslationView] Using KJV fallback for ${translationId}`);
            newChapters.set(translationId, {
              translation,
              chapter: fallbackChapter,
              isLoading: false,
              error: `${KJV_FALLBACK_ERROR_PREFIX} — ${translation.name || translationId} failed to load`,
            });
            setTranslationChapters(new Map(newChapters));
          } catch {
            if (!isCurrent()) return;
            newChapters.set(translationId, {
              translation,
              chapter: null,
              isLoading: false,
              error: error instanceof Error ? error.message : 'Failed to load chapter',
            });
            setTranslationChapters(new Map(newChapters));
          }
        } else {
          newChapters.set(translationId, {
            translation,
            chapter: null,
            isLoading: false,
            error: error instanceof Error ? error.message : 'Failed to load chapter',
          });
          setTranslationChapters(new Map(newChapters));
        }
      }

      // Add a small delay between requests to prevent overwhelming browser resources
      // Only delay if there are more translations to load
      const remainingTranslations = activeView.translationIds.slice(
        activeView.translationIds.indexOf(translationId) + 1
      );
      if (remainingTranslations.length > 0) {
        await new Promise(resolve => setTimeout(resolve, 100)); // 100ms delay
        if (!isCurrent()) return;
      }
    }
  };

  useEffect(() => {
    void (async () => {
      loadActiveView();
      loadTranslations();
    })();
  }, [loadActiveView]);
  
  // If no active view or no translations, default to currentModuleId
  useEffect(() => {
    if (currentModuleId && (!activeView || activeView.translationIds.length === 0)) {
      // Auto-add currentModuleId as the default translation
      addTranslation(currentModuleId);
    }
  }, [activeView, currentModuleId, addTranslation]);

  // Reset scroll to top when chapter changes (arrows, swipe).
  // Verse-anchor scrolls (highlightVerse, cross-ref jumps) run after a short
  // delay and override this with scrollIntoView, so they still land correctly.
  useEffect(() => {
    const el = verseContainerRef.current;
    if (!el) return;
    const raf = requestAnimationFrame(() => { el.scrollTop = 0; });
    return () => cancelAnimationFrame(raf);
  }, [currentBook, currentChapter]);

  // Publish the verse centered in the scroll container. Derived from this
  // component's own loaded data (not bibleStore.chapter, which can lag a
  // navigation) and false while skeleton rows are showing.
  const [verseContentEl, setVerseContentEl] = useState<HTMLDivElement | null>(null);
  const trackerRange = useMemo(() => {
    let loading = false;
    let matched = false;
    let min = Infinity;
    let max = -Infinity;
    translationChapters.forEach(({ chapter, isLoading }) => {
      if (isLoading) loading = true;
      if (chapter?.book !== currentBook || chapter.chapter !== currentChapter) return;
      matched = true;
      chapter.verses.forEach((v) => {
        min = Math.min(min, v.ref.verse);
        max = Math.max(max, v.ref.verse);
      });
    });
    const ready = !loading && matched && max >= min;
    return { ready, minVerse: ready ? min : 1, maxVerse: ready ? max : 1 };
  }, [translationChapters, currentBook, currentChapter]);
  const { entries: planEntries, complete: completePlanDay, pending: pendingPlans } =
    useReaderPlans(currentBook, currentChapter);
  const showPlans = trackerRange.ready && planEntries.length > 0;
  useCurrentVerseTracker(verseContainerRef, verseContentEl, {
    locationKey: `${currentBook}:${currentChapter}`,
    ...trackerRange,
  });
  useRestoreReadingPosition(verseContainerRef, verseContentEl, {
    ...trackerRange,
    book: currentBook,
    chapter: currentChapter,
  });
  useHidingChrome(verseContainerRef, verseContentEl);
  // True when the tap that is about to click began on a text selection: that tap only clears it.
  const selectionAtPressRef = useRef(false);
  const notePress = useCallback(() => {
    const container = verseContainerRef.current;
    selectionAtPressRef.current = selectionAtPressRef.current || (!!container && selectionInside(container));
  }, []);

  useEffect(() => {
    // Reset loading refs when book/chapter changes
    const key = `${currentBook}-${currentChapter}`;
    const lastKey = lastLoadedRef.current ? `${lastLoadedRef.current.book}-${lastLoadedRef.current.chapter}` : null;
    if (key !== lastKey) {
      isLoadingRef.current = false;
      lastLoadedRef.current = null;
      pendingLoadRef.current = null;
    }
    
    if (activeView && activeView.translationIds.length > 0 && translations.length > 0) {
      void (async () => {
        await Promise.all([
          loadChapters(),
          loadAnnotations(),
          ...(primaryTranslationId ? [loadSectionHeadings(), loadChapterTitle(), loadNotes()] : []),
        ]);
      })();
    }
    // Only depend on actual values, not the callback functions
    // The callbacks are stable and will be recreated when their dependencies change anyway
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView?.id, activeView?.translationIds?.join(','), currentBook, currentChapter, translations.length, primaryTranslationId, activeStudyId, configGeneration]);

  // Reload annotations when they are updated (e.g., when a new annotation is created)
  useEffect(() => {
    if (!activeView || activeView.translationIds.length === 0) return;
    
    const handleAnnotationsUpdated = () => {
      loadAnnotations();
      loadSectionHeadings();
      loadChapterTitle();
      loadNotes();
    };
    
    // Listen for annotation updates
    window.addEventListener('annotationsUpdated', handleAnnotationsUpdated);
    
    return () => {
      window.removeEventListener('annotationsUpdated', handleAnnotationsUpdated);
    };
  }, [activeView, currentBook, currentChapter, activeStudyId, loadAnnotations, loadSectionHeadings, loadChapterTitle, loadNotes]);

  // When modules are installed/removed or API configs change, reload translations list
  // and retry any failed chapters
  useEffect(() => {
    const handleTranslationsUpdated = () => {
      loadTranslations();
      const hasErrors = Array.from(translationChapters.values()).some(tc => tc.error);
      if (hasErrors) {
        setConfigGeneration(g => g + 1);
      }
    };
    window.addEventListener('translationsUpdated', handleTranslationsUpdated);
    return () => window.removeEventListener('translationsUpdated', handleTranslationsUpdated);
  }, [translationChapters]);


  // Show loading state if we're initializing
  if (!activeView || activeView.translationIds.length === 0) {
    if (currentModuleId) {
      // We're initializing - show loading
      return (
        <div className="flex items-center justify-center h-full">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-scripture-border border-t-scripture-accent rounded-full animate-spin"></div>
            <div className="text-scripture-muted text-sm">Loading translations...</div>
          </div>
        </div>
      );
    }
    return null;
  }

  const translationList = Array.from(translationChapters.values());
  const bookInfo = getBookById(currentBook);

  // Close pickers when clicking on verse text (but allow text selection)
  const handleClick = (e: React.MouseEvent) => {
    // Don't close if there's an active text selection
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().length > 0) {
      return;
    }

    // A tap on plain text that nothing else claimed brings the top bar back.
    // Marks, cross-references, lens hits and verse numbers stop the event or
    // are excluded by isRevealTarget; popups with `data-chrome-ignore` backdrops
    // are too, so a tap that closes one never doubles as a reveal.
    const clearedSelection = selectionAtPressRef.current;
    selectionAtPressRef.current = false;
    if (!clearedSelection && !e.defaultPrevented && isRevealTarget(e.target as Element)) {
      useChromeStore.getState().reveal();
    }

    // Only close if clicking directly on the content (not on buttons or interactive elements)
    const target = e.target as HTMLElement;
    if (target.tagName !== 'BUTTON' && !target.closest('button') && !target.closest('[role="button"]') && !target.closest('input') && !target.closest('.verse-content')) {
      // Small delay to allow selection to be captured first
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('closePickers'));
      }, 100);
    }
  };

  // Get all verse numbers from all loaded chapters to create aligned rows
  // Also check if any translation is loading to show skeleton
  const allVerseNumbers = new Set<number>();
  const isLoadingAny = translationList.some(({ isLoading }) => isLoading);
  
  translationList.forEach(({ chapter }) => {
    if (chapter) {
      chapter.verses.forEach(verse => allVerseNumbers.add(verse.ref.verse));
    }
  });
  
  // If any translation is loading, estimate verse count from book info
  // This allows us to show skeleton loaders even when no chapters are loaded yet
  if (isLoadingAny && allVerseNumbers.size === 0 && bookInfo) {
    // Estimate verses based on typical chapter lengths (most chapters have 20-50 verses)
    // We'll show skeleton for a reasonable number of verses
    const estimatedVerses = Math.max(30, bookInfo.chapters > 0 ? Math.ceil(50 / bookInfo.chapters) : 30);
    for (let i = 1; i <= estimatedVerses; i++) {
      allVerseNumbers.add(i);
    }
  }
  
  const sortedVerseNumbers = Array.from(allVerseNumbers).sort((a, b) => a - b);
  const gridColsClass = translationList.length === 1 ? 'grid-cols-1' : translationList.length === 2 ? 'grid-cols-2' : 'grid-cols-3';

  // The chapter heading and the translation band live inside the scroller. In
  // Read the top bar overlays the text, so a spacer the height of the bar comes
  // first, and the band sticks below the bar, or at the status bar while the
  // bar is hidden. Nothing about the scroller's own size changes.
  const readHides = topBarCanHide(mode);
  const columnClass = translationList.length === 1 ? ' max-w-2xl mx-auto' : '';
  const canAddTitle = isStudyMode && !!primaryTranslationId;
  const chapterHeading = (isStudyMode || chapterTitle) ? (
    <div
      className={`flex flex-wrap items-center gap-x-3 px-6 pt-4${columnClass}`}
      data-chapter-title={chapterTitle || creatingChapterTitle ? currentChapter : undefined}
      style={{ scrollMarginTop: '80px' }}
    >
      {isStudyMode && (
        <h1 className="font-scripture text-2xl font-semibold leading-[44px] text-scripture-text">{bookInfo?.name ?? currentBook} {currentChapter}</h1>
      )}
      {chapterTitle ? (
        <ChapterTitleEditor
          key={chapterTitle.id}
          title={chapterTitle}
          {...editingProps(chapterTitle.id)}
          onSave={updateChapterTitle}
          onDelete={removeChapterTitle}
          readOnly={!isStudyMode}
        />
      ) : creatingChapterTitle ? (
        <ChapterTitleCreator
          key={`${currentBook}:${currentChapter}:${activeStudyId ?? ''}`}
          draft={drafts.draftFor('title')}
          onSave={async (title) => {
            await createChapterTitle(title);
            drafts.finish('title');
          }}
          onCancel={() => drafts.finish('title')}
        />
      ) : canAddTitle ? (
        <button
          onClick={() => drafts.start('title')}
          className="flex min-h-[44px] items-center gap-1 font-ui text-sm font-medium text-scripture-accent"
        >
          <PlusIcon size={14} weight="bold" aria-hidden />
          Add title
        </button>
      ) : null}
    </div>
  ) : null;

  const translationBand = translationBandVisible(translationList.length, translationList.some(({ error }) => !!error)) ? (
    <div
      className={`sticky z-10 grid gap-4 px-6 py-2 bg-scripture-elevated motion-safe:transition-[top] motion-safe:duration-200 motion-reduce:transition-none ${gridColsClass}`}
      style={{ top: readHides ? `var(--top-chrome-offset, ${TOP_CHROME_FALLBACK})` : 0 }}
    >
      {translationList.map(({ translation, isLoading, error }) => {
        const isFallback = error?.startsWith(KJV_FALLBACK_ERROR_PREFIX);
        return (
          <div key={translation.id} className="flex flex-col">
            <div className="font-medium text-scripture-text flex items-center gap-2">
              {translation.name}
              {isLoading && (
                <div className="w-4 h-4 border-2 border-scripture-border border-t-scripture-accent rounded-full animate-spin"></div>
              )}
            </div>
            {error && (
              <div className={`text-xs mt-0.5 ${isFallback ? 'text-scripture-warning' : 'text-scripture-error'}`}>
                {error}
              </div>
            )}
          </div>
        );
      })}
    </div>
  ) : null;

  return (
    <div className="multi-translation-view flex-1 min-h-0 flex flex-col" onClick={handleClick} data-bible-reader>
      {/* Verse rows - scrollable container */}
      <div
        ref={verseContainerRef}
        className={`flex-1 overflow-y-auto custom-scrollbar min-h-0 [scrollbar-gutter:stable_both-edges]${readHides ? ' top-chrome-scrollbar' : ''}`}
        style={readHides ? { scrollPaddingTop: `var(--top-chrome-inset, ${TOP_CHROME_FALLBACK})` } : undefined}
        onMouseDownCapture={notePress}
        onTouchStartCapture={notePress}
        onMouseUp={handleMouseUp}
        onTouchStart={(e) => { swipeTouchStart(e); cancelSelectionCapture(); }}
        onTouchMove={cancelSelectionCapture}
        onTouchEnd={(e) => { swipeTouchEnd(e); handleTouchEnd(); }}
      >
        {readHides && (
          <div aria-hidden style={{ height: `var(--top-chrome-inset, ${TOP_CHROME_FALLBACK})` }} />
        )}
        {chapterHeading}
        {translationBand}
          <div
            key={layoutKey}
            ref={setVerseContentEl}
            className={`px-6 py-4 space-y-1.5${columnClass}`}
          >
            {sortedVerseNumbers.map(verseNum => {
              const heading = getHeadingBefore(verseNum);
              const verseNotes = getVerseNotes(verseNum);
              const verseRange = selection &&
                selection.startVerse === verseNum &&
                selection.endVerse !== verseNum
                  ? { startVerse: selection.startVerse, endVerse: selection.endVerse }
                  : undefined;
              return (
              <div key={verseNum}>
                {heading && (
                  <div className="mb-2" data-section-heading={heading.id} style={{ scrollMarginTop: '80px' }}>
                    <SectionHeadingEditor
                      key={heading.id}
                      heading={heading}
                      verseNum={verseNum}
                      {...editingProps(heading.id)}
                      onSave={updateSectionHeading}
                      onDelete={removeSectionHeading}
                      readOnly={!isStudyMode}
                    />
                  </div>
                )}
                
                {/* Section heading creator */}
                {isStudyMode && drafts.isOpen(`heading:${verseNum}`) && (
                  <div className="mb-2">
                    <SectionHeadingCreator
                      key={`${currentBook}:${currentChapter}:${activeStudyId ?? ''}`}
                      verseNum={verseNum}
                      draft={drafts.draftFor(`heading:${verseNum}`)}
                      onSave={async (title) => {
                        await createSectionHeading(verseNum, title);
                        drafts.finish(`heading:${verseNum}`);
                      }}
                      onCancel={() => drafts.finish(`heading:${verseNum}`)}
                    />
                  </div>
                )}

                {/* Verse row. WebKit keeps an old row height when the column narrows unless the rows are max-content. */}
                <div
                  className={`grid auto-rows-max gap-4 ${gridColsClass} transition-colors duration-200 ${navSelectedVerse === verseNum ? 'bg-scripture-accent/10 dark:bg-scripture-accent/30 rounded-lg px-2 py-1' : ''}`}
                  data-verse={verseNum}
                >
                  {translationList.map(({ translation, chapter, isLoading, error }) => {
                    const verse = chapter?.verses.find(v => v.ref.verse === verseNum);
                    const isColumnLoading = isLoading && !chapter;
                    
                    return (
                      <div
                        key={`${translation.id}-${verseNum}`}
                        className="verse-cell min-h-[1.5rem] min-w-0"
                      >
                        {isColumnLoading ? (
                          // Elegant skeleton loader - subtle placeholder that doesn't clutter
                          <div className="opacity-50 animate-pulse">
                            <div className="h-4 bg-scripture-elevated rounded w-full mb-1"></div>
                            <div className="h-4 bg-scripture-elevated rounded w-5/6"></div>
                          </div>
                        ) : error && !chapter ? (
                          // Show error only if we don't have any chapter data
                          <div className="text-scripture-error text-sm">
                            <div className="font-medium">Error</div>
                            <div className="text-xs">{error}</div>
                          </div>
                        ) : verse ? (
                          <div className={`scripture-text ${fontSize === 'sm' ? 'text-scripture-sm' : fontSize === 'lg' ? 'text-scripture-lg' : fontSize === 'xl' ? 'text-scripture-xl' : 'text-scripture-base'}`}>
                            <VerseText
                              verse={verse}
                              annotations={filteredAnnotationsByTranslation.get(translation.id) || []}
                              moduleId={translation.id}
                              showVerseNumber={numbersVisible}
                              onVerseNumberClick={
                                primaryTranslationId
                                  ? (verseNum) => {
                                      setVerseMenuAt({ verseNum, translationId: translation.id });
                                      requestAnimationFrame(() => {
                                        const verseEl = verseContainerRef.current?.querySelector(`[data-verse="${verseNum}"]`);
                                        if (verseEl) verseEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                      });
                                    }
                                  : undefined
                              }
                              verseMenu={
                                verseMenuAt?.verseNum === verseNum && verseMenuAt?.translationId === translation.id ? (
                                  <VerseNumberMenu
                                    verseNum={verseNum}
                                    onAddHeading={menuItems.has('heading') && !getHeadingBefore(verseNum) ? () => {
                                      drafts.start(`heading:${verseNum}`);
                                      setVerseMenuAt(null);
                                    } : undefined}
                                    onAddNote={() => {
                                      drafts.start(`note:${verseNum}`);
                                      setVerseMenuAt(null);
                                    }}
                                    onAddObservation={menuItems.has('observation') ? () => {
                                      setVerseMenuAt(null);
                                      window.dispatchEvent(new CustomEvent('openObservationTools', {
                                        detail: {
                                          tab: 'lists',
                                          verseRef: { book: currentBook, chapter: currentChapter, verse: verseNum },
                                        },
                                      }));
                                    } : undefined}
                                    onAddTimeExpression={menuItems.has('time') ? () => {
                                      setVerseMenuAt(null);
                                      window.dispatchEvent(new CustomEvent('openObservationTools', {
                                        detail: {
                                          tab: 'time',
                                          verseRef: { book: currentBook, chapter: currentChapter, verse: verseNum },
                                          autoCreate: true,
                                        },
                                      }));
                                    } : undefined}
                                    onCrossRefs={menuItems.has('crossRefs') ? () => {
                                      setVerseMenuAt(null);
                                      setNavSelectedVerse(verseNum);
                                      openPanel('reference', { referenceInitialTab: 'cross-refs' });
                                    } : undefined}
                                    onOriginalLanguage={menuItems.has('originalLanguage') ? () => {
                                      setVerseMenuAt(null);
                                      setNavSelectedVerse(verseNum);
                                      openPanel('reference', { referenceInitialTab: 'original-lang' });
                                    } : undefined}
                                    onClose={() => setVerseMenuAt(null)}
                                  />
                                ) : undefined
                              }
                              onRemoveAnnotation={removeAnnotation}
                              onRemoveAnnotations={removeAnnotations}
                              onKeywordTap={handleKeywordTap}
                              selectionRange={
                                selection?.moduleId === translation.id && selection?.startVerse === verseNum && selection?.startOffset != null && selection?.endOffset != null
                                  ? { startOffset: selection.startOffset, endOffset: selection.endOffset }
                                  : undefined
                              }
                              lens={lensFor(translation.id, verseNum)}
                            />
                          </div>
                        ) : (
                          <div className="text-scripture-muted text-sm">—</div>
                        )}
                      </div>
                    );
                  })}
                </div>

              {/* Notes for this verse - show once per verse row, only for primary translation */}
              {primaryTranslationId && verseNotes.length > 0 && (
                <div className="mt-2 mb-2">
                  {verseNotes.map((note) => (
                    <NoteEditor
                      key={note.id}
                      note={note}
                      verseNum={verseNum}
                      book={currentBook}
                      chapter={currentChapter}
                      {...editingProps(note.id)}
                      onSave={async (updated) => {
                        // Optimistically reflect the edit in the displayed notes
                        // so it appears immediately, not only after the next
                        // chapter load (see createNote handler below).
                        const prev = notes;
                        setNotes((ns) => ns.map((n) => (n.id === updated.id ? updated : n)));
                        try {
                          await updateNote(updated);
                        } catch {
                          setNotes(prev);
                        }
                      }}
                      onDelete={async (id) => {
                        const prev = notes;
                        setNotes((ns) => ns.filter((n) => n.id !== id));
                        try {
                          await removeNote(id);
                        } catch {
                          setNotes(prev);
                        }
                      }}
                    />
                  ))}
                </div>
              )}

              {/* Note creator */}
              {drafts.isOpen(`note:${verseNum}`) && primaryTranslationId && (
                <div className="mt-2 mb-2">
                  <NoteCreator
                    key={`${currentBook}:${currentChapter}`}
                    verseNum={verseNum}
                    draft={drafts.draftFor(`note:${verseNum}`)}
                    range={verseRange}
                    onSave={async (content) => {
                      const note = await createNote(verseNum, content, verseRange);
                      // Optimistically add the new note to the displayed list so
                      // it shows immediately. Previously this relied solely on the
                      // global 'annotationsUpdated' event to re-query the DB, which
                      // could leave a saved note invisible until the app restarted.
                      if (note) {
                        setNotes((prev) => (prev.some((n) => n.id === note.id) ? prev : [...prev, note]));
                      }
                      drafts.finish(`note:${verseNum}`);
                    }}
                    onCancel={() => drafts.finish(`note:${verseNum}`)}
                  />
                </div>
              )}
            </div>
          );
          })}

          {showPlans && (
            <ReaderPlanEndActions entries={planEntries} onComplete={completePlanDay} pending={pendingPlans} />
          )}

          {/* Copyright notices */}
          {translationList.some(({ translation }) => translation.copyright) && (
            <div className={`grid gap-4 px-4 py-3 border-t border-scripture-muted/20 bg-scripture-surface/50 flex-shrink-0 ${gridColsClass}`}>
              {translationList.map(({ translation }) => (
                <CopyrightNotice key={`copyright-${translation.id}`} translation={translation} />
              ))}
            </div>
          )}
        </div>
      </div>

    </div>
  );
}

/** Copyright notice for a translation, with clickable Lockman link for NASB */
function CopyrightNotice({ translation }: { translation: ApiTranslation }) {
  if (!translation.copyright) {
    return <div className="flex flex-col" />;
  }

  const isNasb = translation.id === 'sword-NASB' || translation.id === 'sword-NASB95';

  return (
    <div className="flex flex-col">
      <p className="text-[10px] text-scripture-muted leading-tight">
        {translation.copyright}
        {isNasb && (
          <>
            {' '}
            <a
              href="https://www.lockman.org"
              target="_blank"
              rel="noopener noreferrer"
              className="text-scripture-accent hover:underline"
              onClick={(e) => {
                e.preventDefault();
                import('@/lib/platform').then(({ openUrl }) => openUrl('https://www.lockman.org'));
              }}
            >
              lockman.org
            </a>
          </>
        )}
      </p>
    </div>
  );
}
