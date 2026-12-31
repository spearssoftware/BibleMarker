/**
 * Annotation State Store
 * 
 * Manages highlighting, symbols, and marking tool state.
 */

import { create } from 'zustand';
import type { 
  Annotation, 
  HighlightColor, 
  SymbolKey, 
  AnnotationType,
  MarkingPreferences,
  MarkingStyle,
  SectionHeading,
  ChapterTitle,
  Note,
} from '@/types';
import { DEFAULT_MARKING_PREFERENCES } from '@/types';
import { updatePreferences } from '@/lib/database';
import type { ScriptureFont, Theme } from '@/lib/theme';

export interface TextSelection {
  moduleId: string;
  book: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
  startWordIndex?: number;
  endWordIndex?: number;
  text: string;
  // Character offsets for precise selection
  startOffset?: number;  // Character offset within start verse text
  endOffset?: number;     // Character offset within end verse text
  startVerseText?: string; // Full text of start verse (for finding offset)
  endVerseText?: string;   // Full text of end verse (for finding offset)
  /** Viewport position for the selection menu (captured when selection is made) */
  menuAnchor?: { x: number; y: number };
  /** Strong's numbers for the selected word(s), if available */
  strongsNumbers?: string[];
}

type FontSize = 'sm' | 'base' | 'lg' | 'xl';

interface AnnotationState {
  // Tool state
  activeTool: AnnotationType | 'symbol' | 'note' | null;
  activeColor: HighlightColor;
  activeSymbol: SymbolKey;
  
  // Selection state
  selection: TextSelection | null;
  isSelecting: boolean;
  
  // Current chapter annotations (loaded from DB)
  annotations: Annotation[];
  sectionHeadings: SectionHeading[];
  chapterTitle: ChapterTitle | null;
  notes: Note[];
  
  // Preferences
  preferences: MarkingPreferences;
  fontSize: FontSize;
  scriptureFont: ScriptureFont;
  theme: Theme;
  highContrast: boolean;
  /** Read-only preference: Study always shows verse numbers. */
  showVerseNumbers: boolean;
  /** null until the user picks one; the default then depends on the position. */
  symbolOpacity: number | null;
  symbolSize: number;
  symbolPosition: 'above' | 'behind';
  /** Default marking pre-selected for new multi-word keywords. */
  defaultMultiWordMarking: MarkingStyle;

  // Toolbar visibility
  toolbarVisible: boolean;
  toolbarExpanded: boolean;
  
  // Actions
  setActiveTool: (tool: AnnotationType | 'symbol' | 'note' | null) => void;
  setActiveColor: (color: HighlightColor) => void;
  setActiveSymbol: (symbol: SymbolKey) => void;
  setSelection: (selection: TextSelection | null) => void;
  setIsSelecting: (selecting: boolean) => void;
  setAnnotations: (annotations: Annotation[]) => void;
  setSectionHeadings: (headings: SectionHeading[]) => void;
  setChapterTitle: (title: ChapterTitle | null) => void;
  setNotes: (notes: Note[]) => void;
  setPreferences: (prefs: MarkingPreferences) => void;
  setFontSize: (size: FontSize) => void;
  setScriptureFont: (font: ScriptureFont) => void;
  setTheme: (theme: Theme) => void;
  setHighContrast: (enabled: boolean) => void;
  setShowVerseNumbers: (show: boolean) => void;
  setSymbolOpacity: (opacity: number) => void;
  setSymbolSize: (size: number) => void;
  setSymbolPosition: (position: 'above' | 'behind') => void;
  setDefaultMultiWordMarking: (marking: MarkingStyle) => void;
  setToolbarVisible: (visible: boolean) => void;
  setToolbarExpanded: (expanded: boolean) => void;
  
  // Color/symbol tracking
  addRecentColor: (color: HighlightColor) => Promise<void>;
  addRecentSymbol: (symbol: SymbolKey) => Promise<void>;
  
  // Clear selection after applying annotation
  clearSelection: () => void;
}

export const useAnnotationStore = create<AnnotationState>((set, get) => ({
  activeTool: null,
  activeColor: 'yellow',
  activeSymbol: 'cross',
  selection: null,
  isSelecting: false,
  annotations: [],
  sectionHeadings: [],
  chapterTitle: null,
  notes: [],
  preferences: DEFAULT_MARKING_PREFERENCES,
  fontSize: 'base',
  scriptureFont: 'crimson-pro',
  theme: 'auto',
  highContrast: false,
  showVerseNumbers: true,
  symbolOpacity: null,
  symbolSize: 1.8,
  symbolPosition: 'behind',
  defaultMultiWordMarking: 'underline',
  toolbarVisible: true,
  toolbarExpanded: false,
  
  setActiveTool: (tool) => set({ activeTool: tool }),
  
  setActiveColor: (color) => {
    set({ activeColor: color });
    // Don't await - this is called synchronously from UI
    get().addRecentColor(color).catch(err => console.warn('Failed to save recent color:', err));
  },
  
  setActiveSymbol: (symbol) => {
    set({ activeSymbol: symbol });
    // Don't await - this is called synchronously from UI
    get().addRecentSymbol(symbol).catch(err => console.warn('Failed to save recent symbol:', err));
  },
  
  setSelection: (selection) => set({ selection }),
  
  setIsSelecting: (isSelecting) => set({ isSelecting }),
  
  setAnnotations: (annotations) => set({ annotations }),
  
  setSectionHeadings: (sectionHeadings) => set({ sectionHeadings }),
  setChapterTitle: (chapterTitle) => set({ chapterTitle }),
  setNotes: (notes) => set({ notes }),
  
  setPreferences: (preferences) => set({ preferences }),
  
  setFontSize: (fontSize) => set({ fontSize }),

  setScriptureFont: (scriptureFont) => set({ scriptureFont }),

  setTheme: (theme) => set({ theme }),

  setHighContrast: (highContrast) => set({ highContrast }),

  setShowVerseNumbers: (showVerseNumbers) => set({ showVerseNumbers }),

  setSymbolOpacity: (symbolOpacity) => set({ symbolOpacity }),

  setSymbolSize: (symbolSize) => set({ symbolSize }),

  setSymbolPosition: (symbolPosition) => set({ symbolPosition }),

  setDefaultMultiWordMarking: (defaultMultiWordMarking) => set({ defaultMultiWordMarking }),

  setToolbarVisible: (toolbarVisible) => set({ toolbarVisible }),
  
  setToolbarExpanded: (toolbarExpanded) => set({ toolbarExpanded }),
  
  addRecentColor: async (color) => {
    const { preferences } = get();
    const recent = [color, ...preferences.recentColors.filter(c => c !== color)].slice(0, 8);
    const updatedPrefs = { ...preferences, recentColors: recent };
    set({ preferences: updatedPrefs });
    // Persist to database
    await updatePreferences({ marking: updatedPrefs });
  },
  
  addRecentSymbol: async (symbol) => {
    const { preferences } = get();
    const recent = [symbol, ...preferences.recentSymbols.filter(s => s !== symbol)].slice(0, 8);
    const updatedPrefs = { ...preferences, recentSymbols: recent };
    set({ preferences: updatedPrefs });
    // Persist to database
    await updatePreferences({ marking: updatedPrefs });
  },
  
  
  clearSelection: () => set({ selection: null, isSelecting: false }),
}));
