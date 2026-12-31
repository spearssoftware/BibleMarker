/**
 * Verse Text Component
 * 
 * Renders a single verse with annotations applied.
 */

import { useState, useRef, useMemo } from 'react';
import type { Verse, VerseRef } from '@/types';
import type { Annotation, TextAnnotation, SymbolAnnotation, SymbolKey } from '@/types';
import { getHighlightColorHex } from '@/types';
import { SymbolIcon, getSymbolMarkup } from '@/lib/symbolDisplay';
import { CrossReferencePopup } from './CrossReferencePopup';
import { VerseOverlay } from './VerseOverlay';
import { useMarkingPresetStore } from '@/stores/markingPresetStore';
import { useEffectiveStudyId } from '@/lib/effectiveStudy';
import { useIsStudyMode } from '@/lib/effectiveMode';
import { findKeywordMatches } from '@/lib/keywordMatching';
import { filterPresetsForMode } from '@/lib/studyFilter';
import { getDebugFlagsSync } from '@/lib/debug';
import { useKeywordExclusionStore } from '@/stores/keywordExclusionStore';
import { useUndoToastStore } from '@/stores/undoToastStore';
import type { ConnectorHit } from '@/lib/chapterAnalysis';

interface ConnectorLens {
  kind: 'connectors';
  /** Connector hits to keep bright in this verse; empty dims the whole verse uniformly. */
  ranges: ConnectorHit[];
  onConnectorTap?: (hit: ConnectorHit) => void;
}

interface CrossRefLens {
  kind: 'crossRefs';
  /** Row key of this verse's cross-reference when it should stay bright; null dims the whole verse. */
  crossRefKey: string | null;
  onCrossRefTap?: (key: string) => void;
}

/**
 * A Discover-layer dimming pass. The connector lens works inside the verse
 * text (phrases stay bright); the cross-reference lens works per verse, so
 * it is applied as a class on the whole content span instead.
 */
export type VerseLens = ConnectorLens | CrossRefLens;

interface VerseTextProps {
  verse: Verse;
  annotations: Annotation[];
  moduleId?: string; // Current translation moduleId for module-scoped keywords
  isSelected?: boolean;
  onRemoveAnnotation?: (id: string) => void;
  onRemoveAnnotations?: (ids: string[]) => void;
  onVerseNumberClick?: (verseNum: number) => void;
  verseMenu?: React.ReactNode;
  /** False hides the verse number and its menu (Read with verse numbers off). */
  showVerseNumber?: boolean;
  onNavigate?: (ref: VerseRef) => void;
  onShowVerse?: (ref: VerseRef) => void; // Show verse in overlay
  onKeywordTap?: (presetId: string, verseRef: VerseRef) => void;
  selectionRange?: { startOffset: number; endOffset: number };
  /** Discover-layer dimming pass — present only while a lens is toggled on. */
  lens?: VerseLens;
}

export function VerseText({ verse, annotations, moduleId, isSelected, onRemoveAnnotation, onRemoveAnnotations, onVerseNumberClick, verseMenu, showVerseNumber = true, onNavigate, onShowVerse, onKeywordTap, selectionRange, lens }: VerseTextProps) {
  const [crossRefState, setCrossRefState] = useState<{ refs: string[]; position: { x: number; y: number } } | null>(null);
  const [overlayVerse, setOverlayVerse] = useState<VerseRef | null>(null);
  const verseContentRef = useRef<HTMLSpanElement>(null);
  const connectorLens = lens?.kind === 'connectors' ? lens : undefined;
  const crossRefLensClass =
    lens?.kind === 'crossRefs' ? (lens.crossRefKey ? ' lens-crossref' : ' lens-dim') : '';
  
  // Get all marking presets for cross-translation keyword highlighting
  const { presets } = useMarkingPresetStore();
  const activeStudyId = useEffectiveStudyId();
  const isStudyMode = useIsStudyMode();
  const { exclusions } = useKeywordExclusionStore();

  // Study shows key words (global + active study); Read and Plan only their own marks
  const filteredPresets = useMemo(
    () => filterPresetsForMode(presets, activeStudyId, isStudyMode),
    [presets, activeStudyId, isStudyMode]
  );
  
  // Get debug flags once for this component
  const debugFlags = getDebugFlagsSync();
  
  // Compute virtual annotations from keyword presets (cross-translation highlighting)
  // These are computed on-the-fly and not persisted
  const virtualAnnotations = useMemo(() => {
    // Use verse.text directly - it's already plain text after parsing
    // extractPlainText is only needed for HTML/OSIS markup, but ESV/ASV text is already clean
    const verseText = verse.text || '';
    
    // Debug: Log ESV-specific debugging for Jeremiah 29 when debug flags are enabled
    const isESVDebug = debugFlags.verseText && verse.ref.book === 'Jer' && verse.ref.chapter === 29;
    
    if (isESVDebug) {
      console.log(`%c[VerseText] ESV Debug - Verse ${verse.ref.verse}`, 'color: orange; font-weight: bold; font-size: 14px;');
      console.log({
        verseText: verseText.substring(0, 200),
        verseTextLength: verseText.length,
        moduleId,
        filteredPresetsCount: filteredPresets.length,
        allPresetsCount: presets.length,
        relevantPresets: filteredPresets
          .filter(p => (p.word?.toLowerCase().includes('jeremiah') || p.word?.toLowerCase().includes('lord')) && 
                       (!p.moduleScope || p.moduleScope === moduleId))
          .map(p => ({
            id: p.id,
            word: p.word,
            moduleScope: p.moduleScope,
            scopes: p.scopes,
            hasSymbol: !!p.symbol,
            hasHighlight: !!p.highlight
          }))
      });
    }
    
    const matches = findKeywordMatches(verseText, verse.ref, filteredPresets, moduleId, exclusions);
    
    if (isESVDebug) {
      console.log(`[VerseText] ESV Debug - Verse ${verse.ref.verse} matches:`, {
        totalMatches: matches.length,
        matches: matches.map(m => ({
          id: m.id,
          type: m.type,
          startOffset: 'startOffset' in m ? m.startOffset : undefined,
          endOffset: 'endOffset' in m ? m.endOffset : undefined,
          selectedText: 'selectedText' in m ? m.selectedText : undefined,
          presetId: 'presetId' in m ? m.presetId : undefined,
          matchedText: 'startOffset' in m && 'endOffset' in m 
            ? verseText.substring(m.startOffset || 0, m.endOffset || 0)
            : undefined
        }))
      });
    }
    
    // Debug: log if we're looking at verse 1 and there are matches
    if (debugFlags.verseText && verse.ref.verse === 1) {
      const jeremiahPresets = filteredPresets.filter(p => p.word?.toLowerCase().includes('jeremiah'));
      const jeremiahMatches = matches.filter(m => 
        ('selectedText' in m && m.selectedText?.toLowerCase().includes('jeremiah')) ||
        ('startOffset' in m && verseText.substring(m.startOffset || 0, m.endOffset || 0).toLowerCase().includes('jeremiah'))
      );
      if (jeremiahMatches.length > 0) {
        console.log(`[VerseText] Found ${jeremiahMatches.length} "Jeremiah" virtual annotations in verse 1:`, jeremiahMatches);
      } else {
        console.log(`[VerseText] No "Jeremiah" virtual annotations found in verse 1.`, {
          totalMatches: matches.length,
          verseText: verseText.substring(0, 150),
          jeremiahPresets: jeremiahPresets.map(p => ({ 
            id: p.id,
            word: p.word,
            studyId: p.studyId,
            scopes: p.scopes,
            moduleScope: p.moduleScope,
            hasSymbol: !!p.symbol,
            hasHighlight: !!p.highlight
          })),
          activeStudyId,
          allPresetsCount: presets.length,
          filteredPresetsCount: filteredPresets.length
        });
      }
    }
    
    return matches;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- filteredPresets already reflects presets/activeStudyId; debug output only
  }, [verse.text, verse.ref, filteredPresets, moduleId, exclusions]);

  // Merge real annotations with virtual annotations
  // Virtual annotations are filtered out if a real annotation already covers the same range
  // EXCEPT: if the real annotation has the same presetId, prefer the virtual one (it's from the keyword preset)
  const allAnnotations = useMemo(() => {
    // Build a map of real annotation ranges with their presetIds
    const realAnnotationMap = new Map<string, { start: number; end: number; presetId?: string }>();
    
    for (const ann of annotations) {
      if ('startOffset' in ann && 'endOffset' in ann) {
        const key = `${ann.startOffset}-${ann.endOffset}`;
        realAnnotationMap.set(key, {
          start: ann.startOffset!,
          end: ann.endOffset!,
          presetId: 'presetId' in ann ? ann.presetId : undefined
        });
      }
    }
    
    // Filter out real annotations that have the same presetId as a virtual annotation
    // (These are likely duplicates created before we fixed the bug)
    const filteredRealAnnotations = annotations.filter(ann => {
      if ('startOffset' in ann && 'endOffset' in ann && 'presetId' in ann && ann.presetId) {
        // Check if there's a virtual annotation with the same presetId and overlapping range
        const hasMatchingVirtual = virtualAnnotations.some(vann => {
          if ('startOffset' in vann && 'endOffset' in vann && vann.presetId === ann.presetId) {
            // Check if ranges overlap
            return vann.startOffset! < ann.endOffset! && vann.endOffset! > ann.startOffset!;
          }
          return false;
        });
        // If there's a matching virtual annotation, filter out the real one
        return !hasMatchingVirtual;
      }
      return true; // Keep real annotations without presetId or without offsets
    });
    
    // Only include virtual annotations that don't overlap with remaining real annotations
    // Use filteredRealAnnotations to build the overlap map (not the original annotations)
    const filteredRealAnnotationMap = new Map<string, { start: number; end: number; presetId?: string }>();
    for (const ann of filteredRealAnnotations) {
      if ('startOffset' in ann && 'endOffset' in ann) {
        const key = `${ann.startOffset}-${ann.endOffset}`;
        filteredRealAnnotationMap.set(key, {
          start: ann.startOffset!,
          end: ann.endOffset!,
          presetId: 'presetId' in ann ? ann.presetId : undefined
        });
      }
    }
    
    const filteredVirtual = virtualAnnotations.filter(vann => {
      if ('startOffset' in vann && 'endOffset' in vann) {
        // Check if any remaining real annotation covers this range
        // BUT: if virtual annotation has a presetId and real annotation doesn't (or has different one), prefer virtual
        const hasOverlap = Array.from(filteredRealAnnotationMap.values()).some(realRange => {
          const overlaps = vann.startOffset! < realRange.end && vann.endOffset! > realRange.start;
          if (!overlaps) return false;
          
          // If virtual has presetId and real doesn't, prefer virtual (don't filter it out)
          if (vann.presetId && !realRange.presetId) {
            return false; // Don't consider this an overlap - prefer virtual
          }
          
          // If both have presetIds and they're different, prefer virtual (it's from keyword matching)
          if (vann.presetId && realRange.presetId && vann.presetId !== realRange.presetId) {
            return false; // Don't consider this an overlap - prefer virtual
          }
          
          return true; // Overlap with same presetId or real has presetId but virtual doesn't
        });
        
        // Debug: log if "Jeremiah" virtual annotation is being filtered out
        const isJeremiahDebug = debugFlags.verseText && verse.ref.verse === 1 && 
            (('selectedText' in vann && vann.selectedText?.toLowerCase().includes('jeremiah')) ||
             verse.text.substring(vann.startOffset || 0, vann.endOffset || 0).toLowerCase().includes('jeremiah'));
        const isLORDVerse15Debug = debugFlags.verseText && verse.ref.verse === 15 && 
            (('selectedText' in vann && (vann.selectedText?.toLowerCase().includes('lord') || vann.selectedText === 'LORD')) ||
             verse.text.substring(vann.startOffset || 0, vann.endOffset || 0).toLowerCase().includes('lord'));
        
        if (isJeremiahDebug || isLORDVerse15Debug) {
          // Calculate overlapping ranges using the same logic as hasOverlap (with preference)
          const overlappingReal = Array.from(filteredRealAnnotationMap.values()).filter(realRange => {
            const overlaps = vann.startOffset! < realRange.end && vann.endOffset! > realRange.start;
            if (!overlaps) return false;
            
            // Apply same preference logic as hasOverlap check
            if (vann.presetId && !realRange.presetId) {
              return false; // Virtual preferred, don't count as overlap
            }
            if (vann.presetId && realRange.presetId && vann.presetId !== realRange.presetId) {
              return false; // Virtual preferred, don't count as overlap
            }
            return true; // Real overlap that would cause filtering
          });
          // Find the actual real annotations that overlap
          const overlappingRealAnnotations = annotations.filter(ann => {
            if ('startOffset' in ann && 'endOffset' in ann) {
              return ann.startOffset! < vann.endOffset! && ann.endOffset! > vann.startOffset!;
            }
            return false;
          });
          
          const overlappingDetails = overlappingRealAnnotations.map(ann => {
            const annStart = 'startOffset' in ann ? ann.startOffset : undefined;
            const annEnd = 'startOffset' in ann ? ann.endOffset : undefined;
            return {
              id: ann.id,
              type: ann.type,
              startOffset: annStart,
              endOffset: annEnd,
              presetId: 'presetId' in ann ? ann.presetId : undefined,
              selectedText: 'selectedText' in ann ? ann.selectedText : undefined,
              actualText: annStart !== undefined && annEnd !== undefined 
                ? verse.text.substring(annStart, annEnd) 
                : undefined,
              hasSamePresetId: 'presetId' in ann && ann.presetId === vann.presetId
            };
          });
          
          console.log(`[VerseText] Virtual annotation in verse ${verse.ref.verse}:`, {
            virtualAnnotation: {
              id: vann.id,
              type: vann.type,
              startOffset: vann.startOffset,
              endOffset: vann.endOffset,
              presetId: vann.presetId,
              matchedText: verse.text.substring(vann.startOffset || 0, vann.endOffset || 0)
            },
            hasOverlap,
            overlappingRealRanges: overlappingReal,
            overlappingRealAnnotations: overlappingDetails,
            allRealAnnotations: Array.from(filteredRealAnnotationMap.values()),
            allRealAnnotationsFull: filteredRealAnnotations.map(ann => ({
              id: ann.id,
              type: ann.type,
              startOffset: 'startOffset' in ann ? ann.startOffset : undefined,
              endOffset: 'endOffset' in ann ? ann.endOffset : undefined,
              presetId: 'presetId' in ann ? ann.presetId : undefined,
              selectedText: 'selectedText' in ann ? ann.selectedText : undefined
            })),
            willBeIncluded: !hasOverlap,
            reason: hasOverlap 
              ? `Filtered out due to overlap with ${overlappingDetails.length} real annotation(s)`
              : 'Will be included'
          });
        }
        
        return !hasOverlap;
      }
      return true; // Include if no offset info (shouldn't happen, but be safe)
    });
    
    return [...filteredRealAnnotations, ...filteredVirtual];
  // eslint-disable-next-line react-hooks/exhaustive-deps -- verse text/ref only used for debug output
  }, [annotations, virtualAnnotations]);

  // Separate annotation types
  const textAnnotations = allAnnotations.filter(
    (a): a is TextAnnotation => a.type !== 'symbol'
  );
  const symbolAnnotations = allAnnotations.filter(
    (a): a is SymbolAnnotation => a.type === 'symbol'
  );

  // Get symbols before this verse (legacy positioning)
  // Exclude virtual annotations (empty moduleId) - they should be rendered inline, not before verse
  // Only include real annotations (non-empty moduleId) that have position 'before' and no wordIndex
  // AND no valid offsets (if it has offsets, it should be rendered inline, not before verse)
  const symbolsBefore = symbolAnnotations.filter(
    s => s.ref && 
         s.position === 'before' && 
         s.wordIndex === undefined && 
         s.moduleId && s.moduleId.length > 0 &&
         (s.startOffset === undefined || s.endOffset === undefined) // No valid offsets = legacy before-verse positioning
  );
  const symbolsAfter = symbolAnnotations.filter(
    s => s.ref && 
         s.position === 'after' && 
         s.wordIndex === undefined && 
         s.moduleId && s.moduleId.length > 0 &&
         (s.startOffset === undefined || s.endOffset === undefined) // No valid offsets = legacy after-verse positioning
  );
  
  // Get symbols on a range: center (legacy overlay/above) or before (inline in front of word)
  // This includes virtual annotations (empty moduleId) which should be rendered inline
  // For virtual annotations with position 'before', they should have startOffset/endOffset to be rendered inline
  const centerSymbols = symbolAnnotations.filter(
    s => (s.position === 'center' || s.position === 'before') && s.ref && s.ref.verse === verse.ref.verse
  );

  // Helper to split text into words and get their character positions
  function splitIntoWords(text: string): Array<{ word: string; startIndex: number; endIndex: number }> {
    const words: Array<{ word: string; startIndex: number; endIndex: number }> = [];
    const wordRegex = /\S+/g; // Matches one or more non-whitespace characters
    let match;
    
    while ((match = wordRegex.exec(text)) !== null) {
      words.push({
        word: match[0],
        startIndex: match.index,
        endIndex: match.index + match[0].length
      });
    }
    
    return words;
  }

  // Convert word indices to character offsets for rendering
  function wordIndicesToCharOffsets(
    plainText: string,
    startWordIndex: number | undefined,
    endWordIndex: number | undefined
  ): { start: number; end: number } | null {
    if (startWordIndex === undefined || endWordIndex === undefined) {
      return null;
    }
    
    const words = splitIntoWords(plainText);
    if (words.length === 0 || startWordIndex >= words.length || endWordIndex >= words.length) {
      return null;
    }
    
    const startChar = words[startWordIndex].startIndex;
    const endChar = words[endWordIndex].endIndex;
    
    return { start: startChar, end: endChar };
  }

  // Render verse text with annotations using a segment-based approach
  // This is more reliable than string manipulation - we split text into segments
  // where each segment has a uniform set of styles
  const renderAnnotatedText = (sourceText: string): string => {
    const verseNum = verse.ref.verse;
    
    // Get annotations that apply to this verse
    const verseAnnotations = textAnnotations.filter(ann => {
      return ann.startRef.verse <= verseNum && ann.endRef.verse >= verseNum;
    });

    // Get center symbols for this verse
    const verseCenterSymbols = centerSymbols.filter(sym => {
      return sym.ref && sym.ref.verse === verseNum && 
             (sym.endRef === undefined || sym.endRef.verse === verseNum);
    });

    const noMarkup = verseAnnotations.length === 0 && verseCenterSymbols.length === 0 && !selectionRange;

    // If no annotations, no selection, and no connector lens pass, return
    // as-is. The lens pass must still run a verse with zero connectors (empty
    // `lens.ranges`) so it gets dimmed uniformly like every other non-primary
    // column. (The cross-reference lens never touches the HTML — see the
    // content span's className.)
    if (noMarkup && !connectorLens) {
      return sourceText;
    }

    // Fast path: lens on, but this verse has no connector hits, no annotations,
    // no symbols, and no active selection — the whole verse is just uniformly
    // dimmed, so skip the segment/boundary machinery below entirely.
    if (connectorLens && connectorLens.ranges.length === 0 && noMarkup) {
      return `<span class="lens-dim">${escapeHtml(sourceText)}</span>`;
    }

    // sourceText is already plain text (SWORD strips OSIS tags, ESV strips HTML)
    // No further extraction needed
    const plainText = sourceText;
    if (!plainText || plainText.length === 0) {
      return sourceText;
    }

    // Collect all annotation ranges with their styles
    interface AnnotationRange {
      start: number;
      end: number;
      textAnnotations: TextAnnotation[];
      symbolAnnotations: SymbolAnnotation[];
    }

    const ranges: AnnotationRange[] = [];

    // Add text annotations - prefer word indices, fall back to character offsets
    for (const ann of verseAnnotations) {
      if (ann.startRef.verse === verseNum && ann.endRef.verse === verseNum) {
        // Try word indices first (new approach)
        let charOffsets: { start: number; end: number } | null = null;
        
        if (ann.startWordIndex !== undefined && ann.endWordIndex !== undefined) {
          charOffsets = wordIndicesToCharOffsets(plainText, ann.startWordIndex, ann.endWordIndex);
        }
        
        // Fall back to character offsets (backward compatibility)
        if (!charOffsets && ann.startOffset !== undefined && ann.endOffset !== undefined) {
          // Validate and clamp offsets to text bounds
          const start = Math.max(0, Math.min(ann.startOffset, plainText.length));
          const end = Math.max(start, Math.min(ann.endOffset, plainText.length));
          charOffsets = { start, end };
        }
        
        if (charOffsets) {
          // Ensure offsets are within bounds
          charOffsets.start = Math.max(0, Math.min(charOffsets.start, plainText.length));
          charOffsets.end = Math.max(charOffsets.start, Math.min(charOffsets.end, plainText.length));
          let range = ranges.find(r => r.start === charOffsets!.start && r.end === charOffsets!.end);
          if (!range) {
            range = { 
              start: charOffsets.start, 
              end: charOffsets.end, 
              textAnnotations: [], 
              symbolAnnotations: [] 
            };
            ranges.push(range);
          }
          range.textAnnotations.push(ann);
        }
      }
    }

    // Add center symbols - prefer word indices, fall back to character offsets
    // Merge overlapping ranges to prevent duplicate symbols on the same word
    for (const sym of verseCenterSymbols) {
      let charOffsets: { start: number; end: number } | null = null;
      
      if (sym.startWordIndex !== undefined && sym.endWordIndex !== undefined) {
        charOffsets = wordIndicesToCharOffsets(plainText, sym.startWordIndex, sym.endWordIndex);
      }
      
      // Fall back to character offsets (backward compatibility)
      if (!charOffsets && sym.startOffset !== undefined && sym.endOffset !== undefined) {
        // Validate and clamp offsets to text bounds
        const start = Math.max(0, Math.min(sym.startOffset, plainText.length));
        const end = Math.max(start, Math.min(sym.endOffset, plainText.length));
        
        // Debug: log if offsets were out of bounds (indicates cached text issue)
        if (debugFlags.verseText && (sym.startOffset !== start || sym.endOffset !== end)) {
          console.warn(`[VerseText] Symbol offset out of bounds for verse ${verse.ref.verse}:`, {
            original: { start: sym.startOffset, end: sym.endOffset },
            clamped: { start, end },
            textLength: plainText.length,
            isVirtual: !sym.moduleId || sym.moduleId === '',
            presetId: sym.presetId
          });
        }
        
        charOffsets = { start, end };
      }
      
      if (charOffsets) {
        // Ensure offsets are within bounds
        const originalStart = charOffsets.start;
        const originalEnd = charOffsets.end;
        charOffsets.start = Math.max(0, Math.min(charOffsets.start, plainText.length));
        charOffsets.end = Math.max(charOffsets.start, Math.min(charOffsets.end, plainText.length));
        
        // Debug: log if offsets were clamped
        if (debugFlags.verseText && (originalStart !== charOffsets.start || originalEnd !== charOffsets.end)) {
          console.warn(`[VerseText] Symbol offset clamped for verse ${verse.ref.verse}:`, {
            original: { start: originalStart, end: originalEnd },
            clamped: { start: charOffsets.start, end: charOffsets.end },
            textLength: plainText.length
          });
        }
        // First try exact match
        let range = ranges.find(r => r.start === charOffsets!.start && r.end === charOffsets!.end);
        
        // If no exact match, merge into any range that actually overlaps this one.
        // A previous tolerance-based check ("close in position, within 10 chars")
        // was removed because it incorrectly merged annotations on adjacent words
        // — e.g. marking "Me" in "branch in Me" (offsets 16-18) would get pulled
        // into the existing "branch" range (offsets 6-12) because the end offsets
        // differed by only 6. True same-word drift between a preset's paired text
        // and symbol annotations is handled by the exact-offset match above.
        if (!range) {
          range = ranges.find(r => !(charOffsets!.end <= r.start || charOffsets!.start >= r.end));
        }
        
        if (!range) {
          range = { 
            start: charOffsets.start, 
            end: charOffsets.end, 
            textAnnotations: [], 
            symbolAnnotations: [] 
          };
          ranges.push(range);
        } else {
          // Update range bounds to include both ranges
          range.start = Math.min(range.start, charOffsets.start);
          range.end = Math.max(range.end, charOffsets.end);
        }
        
        // Only add symbol if not already present (by ID or by same symbol type)
        // This prevents duplicate symbols when multiple virtual annotations or variants match the same word
        // Since we're merging overlapping ranges, if the range already has this symbol type, skip it
        const alreadyHasSymbol = range.symbolAnnotations.some(s => {
          // Same ID = same annotation
          if (s.id === sym.id) return true;
          // Same symbol type = duplicate (we only want one symbol per word)
          if (s.symbol === sym.symbol) return true;
          return false;
        });
        
        if (!alreadyHasSymbol) {
          range.symbolAnnotations.push(sym);
        }
      }
    }

    // Final deduplication: ensure each range only has one symbol of each type
    // This handles cases where multiple symbols of the same type were added before merging
    for (const range of ranges) {
      if (range.symbolAnnotations.length > 1) {
        // Group by symbol type and keep only the first of each type
        const seenSymbols = new Set<SymbolKey>();
        range.symbolAnnotations = range.symbolAnnotations.filter(sym => {
          if (seenSymbols.has(sym.symbol)) {
            return false; // Already have this symbol type
          }
          seenSymbols.add(sym.symbol);
          return true;
        });
      }
    }

    // Final merge pass: merge any remaining overlapping ranges with symbols
    // This catches cases where ranges were created separately but refer to the same word
    ranges.sort((a, b) => a.start - b.start);
    const mergedRanges: AnnotationRange[] = [];
    for (const range of ranges) {
      // Try to find an existing range that overlaps with this one
      let merged = false;
      for (const existing of mergedRanges) {
        const overlaps = !(range.end <= existing.start || range.start >= existing.end);
        
        // If both ranges have symbols and overlap, merge them (we want one symbol per word position)
        if (overlaps && range.symbolAnnotations.length > 0 && existing.symbolAnnotations.length > 0) {
          // Merge symbols - deduplicate by type
          for (const sym of range.symbolAnnotations) {
            if (!existing.symbolAnnotations.some(s => s.symbol === sym.symbol)) {
              existing.symbolAnnotations.push(sym);
            }
          }
          // Merge text annotations
          for (const ann of range.textAnnotations) {
            if (!existing.textAnnotations.some(a => a.id === ann.id)) {
              existing.textAnnotations.push(ann);
            }
          }
          // Expand bounds to include both
          existing.start = Math.min(existing.start, range.start);
          existing.end = Math.max(existing.end, range.end);
          merged = true;
          break;
        }
      }
      
      if (!merged) {
        mergedRanges.push({ ...range }); // Create a copy
      }
    }
    
    // Replace ranges with merged ranges
    ranges.length = 0;
    ranges.push(...mergedRanges);

    // Build segments: split text at all annotation boundaries
    // Each segment will have a list of annotations that apply to it
    interface TextSegment {
      start: number;
      end: number;
      text: string;
      annotations: TextAnnotation[];
      symbols: SymbolAnnotation[];
    }

    const segments: TextSegment[] = [];
    const boundaries = new Set<number>([0, plainText.length]);
    
    // Collect all boundary points
    for (const range of ranges) {
      boundaries.add(range.start);
      boundaries.add(range.end);
    }

    // Add selection range boundaries (clamped values reused later for segment matching)
    const selStart = selectionRange ? Math.max(0, Math.min(selectionRange.startOffset, plainText.length)) : -1;
    const selEnd = selectionRange ? Math.max(selStart, Math.min(selectionRange.endOffset, plainText.length)) : -1;
    if (selectionRange) {
      boundaries.add(selStart);
      boundaries.add(selEnd);
    }

    // Connector Lens boundaries: each hit's start/end so segments align exactly
    // with connector ranges (a segment is then always fully inside or fully
    // outside a hit — never a partial overlap).
    if (connectorLens) {
      for (const hit of connectorLens.ranges) {
        boundaries.add(Math.max(0, Math.min(hit.start, plainText.length)));
        boundaries.add(Math.max(0, Math.min(hit.end, plainText.length)));
      }
    }

    const sortedBoundaries = Array.from(boundaries).sort((a, b) => a - b);

    // Create segments between boundaries
    for (let i = 0; i < sortedBoundaries.length - 1; i++) {
      const start = sortedBoundaries[i];
      const end = sortedBoundaries[i + 1];
      const text = plainText.substring(start, end);
      
      // Find which annotations apply to this segment
      const segmentAnnotations: TextAnnotation[] = [];
      const segmentSymbolsMap = new Map<SymbolKey, SymbolAnnotation>(); // Use Map to deduplicate by symbol type

      for (const range of ranges) {
        // Annotation applies if it overlaps with this segment
        // Use <= for end to include adjacent ranges (range ends exactly where segment starts)
        if (range.start < end && range.end > start) {
          segmentAnnotations.push(...range.textAnnotations);
          // Deduplicate symbols by symbol type - only keep one of each type
          for (const sym of range.symbolAnnotations) {
            if (!segmentSymbolsMap.has(sym.symbol)) {
              segmentSymbolsMap.set(sym.symbol, sym);
            }
          }
        }
      }

      segments.push({
        start,
        end,
        text,
        annotations: segmentAnnotations,
        symbols: Array.from(segmentSymbolsMap.values()),
      });
    }

    // Render each segment with its combined styles
    const htmlSegments: string[] = [];

    for (const segment of segments) {
      const inSelection = selectionRange && segment.start >= selStart && segment.end <= selEnd;
      const selOpen = inSelection ? '<mark class="selection-active-highlight">' : '';
      const selClose = inSelection ? '</mark>' : '';

      // Connector Lens wrap: a segment covered by a connector hit stays bright
      // (`.lens-connector`, carrying the data attrs `handleVerseContentClick`
      // reads back out); every other segment dims (`.lens-dim`). Segment
      // boundaries were split on hit start/end above, so a segment is always
      // either fully inside or fully outside a hit.
      let lensOpen = '';
      let lensClose = '';
      if (connectorLens) {
        const hit = connectorLens.ranges.find(r => segment.start >= r.start && segment.end <= r.end);
        if (hit) {
          lensOpen =
            `<span class="lens-connector" data-connector-verse="${hit.verse}" ` +
            `data-connector-start="${hit.start}" data-connector-end="${hit.end}" ` +
            `data-connector-phrase="${escapeAttr(hit.phrase)}" data-connector-category="${hit.category}">`;
          lensClose = '</span>';
        } else {
          lensOpen = '<span class="lens-dim">';
          lensClose = '</span>';
        }
      }

      if (segment.annotations.length === 0 && segment.symbols.length === 0) {
        // No annotations - output plain text (maybe with selection highlight)
        htmlSegments.push(`${selOpen}${lensOpen}${escapeHtml(segment.text)}${lensClose}${selClose}`);
      } else {
        // Combine styles from all annotations
        const combinedStyles: string[] = [];
        const annotationIds: string[] = [];

        for (const ann of segment.annotations) {
          annotationIds.push(ann.id);
          if (ann.type === 'highlight') {
            combinedStyles.push(`background-color: ${getHighlightColorHex(ann.color)}40`);
          }
          if (ann.type === 'textColor') {
            combinedStyles.push(`color: ${getHighlightColorHex(ann.color)}`);
          }
          if (ann.type === 'underline') {
            combinedStyles.push(`text-decoration: underline`);
            combinedStyles.push(`text-decoration-color: ${getHighlightColorHex(ann.color)}`);
            combinedStyles.push(`text-decoration-style: ${ann.underlineStyle || 'solid'}`);
          }
        }

        // Handle symbols: the word can ALSO carry a highlight/underline/textColor decoration.
        // Layering matters (see index.css): the symbol watermark is z-0 and .annotation-text
        // is z-1 inside the wrapper, so a highlight band must go on the wrapper (paints behind
        // both the symbol and the text); underline/textColor go on the text itself.
        if (segment.symbols.length > 0) {
          const symAnn = segment.symbols[0];
          const symbolMarkup = getSymbolMarkup(symAnn.symbol);
          const symbolColor = symAnn.color ? getHighlightColorHex(symAnn.color) : undefined;
          annotationIds.push(symAnn.id);
          const classNames = `symbol-inline annotation-group ${annotationIds.map(id => `annotation-${id}`).join(' ')}`;
          const removeButton = `<button class="annotation-remove" data-annotation-ids="${annotationIds.join(',')}" title="Remove annotation" aria-label="Remove annotation"></button>`;

          // Split segment text into word content and trailing punctuation
          // This prevents symbols from appearing next to periods, commas, etc.
          const segmentText = segment.text;
          const trailingPunctMatch = segmentText.match(/([.,;:!?)\]}\s]*)$/);
          const trailingPunct = trailingPunctMatch ? trailingPunctMatch[1] : '';
          const wordContent = trailingPunct ? segmentText.slice(0, -trailingPunct.length) : segmentText;

          // Split styles by target in one pass: the background highlight paints behind the
          // symbol → on the wrapper; everything else (underline, textColor) goes on the word.
          let bandColor: string | null = null;
          let hasUnderline = false;
          const textStyles: string[] = [];
          for (const s of combinedStyles) {
            if (s.startsWith('background-color')) {
              bandColor = s.slice(s.indexOf(':') + 1).trim();
            } else {
              textStyles.push(s);
              if (s === 'text-decoration: underline') hasUnderline = true;
            }
          }
          // With a symbol behind the word, drop the underline a little so it clears the symbol.
          if (hasUnderline) textStyles.push('text-underline-offset: 0.2em');
          const symbolColorStyle = symbolColor ? `color: ${symbolColor};` : '';
          // The wrapper is inline-block, so a plain background fills the whole line-height box
          // and looks too tall. Paint a fixed-height band (clipped via background-size) so it
          // hugs the word like a normal inline highlight, still behind the symbol + text.
          const wrapperStyleAttr = bandColor
            ? ` style="background: linear-gradient(${bandColor}, ${bandColor}) center / 100% 1.4em no-repeat"`
            : '';
          const textStyleAttr = textStyles.length ? ` style="${textStyles.join('; ')}"` : '';
          htmlSegments.push(
            `${selOpen}${lensOpen}<span class="${classNames}" data-annotation-ids="${annotationIds.join(',')}">` +
            `<span class="symbol-wrapper"${wrapperStyleAttr}>` +
            `<span class="symbol-overlay"${symbolColorStyle ? ` style="${symbolColorStyle}"` : ''}>${symbolMarkup}</span>` +
            `<span class="annotation-text"${textStyleAttr}>${escapeHtml(wordContent)}</span>` +
            `</span>${escapeHtml(trailingPunct)}${removeButton}</span>${lensClose}${selClose}`
          );
        } else {
          // Only text annotations
          const styleAttr = combinedStyles.length ? ` style="${combinedStyles.join('; ')}"` : '';
          const classNames = `annotation-group ${annotationIds.map(id => `annotation-${id}`).join(' ')}`;
          const removeButton = `<button class="annotation-remove" data-annotation-ids="${annotationIds.join(',')}" title="Remove annotation" aria-label="Remove annotation"></button>`;
          htmlSegments.push(`${selOpen}${lensOpen}<span${styleAttr} class="${classNames}" data-annotation-ids="${annotationIds.join(',')}"><span class="annotation-text">${escapeHtml(segment.text)}</span>${removeButton}</span>${lensClose}${selClose}`);
        }
      }
    }

    return htmlSegments.join('');
  };

  // Helper to escape HTML (for safety, though we control the content)
  function escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Helper to escape a value for use inside a double-quoted HTML attribute.
  // escapeHtml() alone doesn't escape quote characters (textContent -> innerHTML
  // leaves them literal), which matters here since connector phrases are placed
  // inside data-connector-phrase="...".
  function escapeAttr(text: string): string {
    return escapeHtml(text).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // verse.text is already plain text (SWORD strips OSIS tags, ESV strips HTML)
  const baseContent = verse.text || '';
  const plainTextForOffset = baseContent;

  // Render annotations on the base text (use a local copy so the linter knows we aren't modifying the prop)
  const contentSrc = String(baseContent);
  const content = renderAnnotatedText(contentSrc);

  // Handle clicks on remove buttons and cross-references (using event delegation)
  const handleVerseContentClick = (e: React.MouseEvent<HTMLSpanElement>) => {
    const target = e.target as HTMLElement;
    
    // Check for remove button clicks
    const removeBtn = target.closest('.annotation-remove') as HTMLElement;
    if (removeBtn) {
      const idsAttr = removeBtn.getAttribute('data-annotation-ids');
      if (idsAttr) {
        e.preventDefault();
        e.stopPropagation();

        const ids = idsAttr.split(',').filter(Boolean);

        // Virtual annotations: create an exclusion (only need one — they share the same preset/verse)
        const virtualId = ids.find(id => id.startsWith('virtual-'));
        if (virtualId) {
          const match = virtualId.match(/^virtual-([0-9a-f-]{36})-(.+?)-(\d+)-(\d+)-(\d+)-/);
          if (match) {
            const [, presetId, book, chapterStr, verseStr, startOffsetStr] = match;
            const ann = virtualAnnotations.find(a => a.id === virtualId);
            const matchedText = ann && 'selectedText' in ann ? ann.selectedText || '' : '';
            if (matchedText) {
              useKeywordExclusionStore.getState().addExclusion(
                presetId, book, parseInt(chapterStr), parseInt(verseStr), matchedText, parseInt(startOffsetStr)
              ).then((exclusion) => {
                useUndoToastStore.getState().show(
                  `"${matchedText}" dismissed`,
                  () => useKeywordExclusionStore.getState().removeExclusion(exclusion.id)
                );
              }).catch((err) => {
                console.error('Failed to create keyword exclusion:', err);
              });
            }
          }
          return;
        }

        // Real annotations: delete all in the group at once
        if (onRemoveAnnotations) {
          onRemoveAnnotations(ids);
        } else if (onRemoveAnnotation) {
          for (const id of ids) {
            onRemoveAnnotation(id);
          }
        }
      }
      return;
    }

    // Check for Connector Lens taps. Deliberately checked before the
    // annotation-group branch below: while the lens is on, tapping a
    // connector that's also a marked keyword opens the lens prompt, not the
    // keyword list — the lens span wraps the annotation-group span, so
    // `.closest('.lens-connector')` finds it first regardless of nesting.
    if (lens?.kind === 'crossRefs' && lens.crossRefKey && lens.onCrossRefTap) {
      // Whole-verse lens: a simple tap on a bright verse opens its passages —
      // except on a keyword, remove button, or cross-reference link, which keep
      // their own behavior below.
      const sel = window.getSelection();
      const onOwnTarget = target.closest(
        `${onKeywordTap ? '.annotation-group, ' : ''}.annotation-remove, .cross-ref`
      );
      if (!onOwnTarget && (!sel || sel.isCollapsed)) {
        e.preventDefault();
        e.stopPropagation();
        lens.onCrossRefTap(lens.crossRefKey);
        return;
      }
    }

    if (lens?.kind === 'connectors' && lens.onConnectorTap) {
      const connectorEl = target.closest('.lens-connector') as HTMLElement;
      if (connectorEl) {
        // Only trigger on a simple tap (collapsed selection — not a text drag/selection)
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) {
          const verseAttr = connectorEl.getAttribute('data-connector-verse');
          const startAttr = connectorEl.getAttribute('data-connector-start');
          const endAttr = connectorEl.getAttribute('data-connector-end');
          const phraseAttr = connectorEl.getAttribute('data-connector-phrase');
          const categoryAttr = connectorEl.getAttribute('data-connector-category');
          if (verseAttr && startAttr && endAttr && phraseAttr && categoryAttr) {
            e.preventDefault();
            e.stopPropagation();
            lens.onConnectorTap({
              verse: parseInt(verseAttr, 10),
              start: parseInt(startAttr, 10),
              end: parseInt(endAttr, 10),
              phrase: phraseAttr,
              category: categoryAttr as ConnectorHit['category'],
            });
            return;
          }
        }
      }
    }

    // Check for cross-reference clicks
    const crossRef = target.closest('.cross-ref') as HTMLElement;
    if (crossRef) {
      e.preventDefault();
      e.stopPropagation();
      const refsStr = crossRef.getAttribute('data-refs');
      if (refsStr) {
        const refs = refsStr.split(',').map(r => r.trim());
        const rect = crossRef.getBoundingClientRect();
        setCrossRefState({
          refs,
          position: {
            x: rect.left + rect.width / 2,
            y: rect.bottom + 8,
          },
        });
      }
    }

    // Check for annotation-group taps (keyword tap to open list)
    if (onKeywordTap) {
      const annotationGroup = target.closest('.annotation-group') as HTMLElement;
      if (annotationGroup && !target.closest('.annotation-remove') && !target.closest('.cross-ref')) {
        // Only trigger on a simple tap (collapsed selection — not a text drag/selection)
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) {
          const annotationIdsStr = annotationGroup.getAttribute('data-annotation-ids');
          if (annotationIdsStr) {
            const annotationIds = annotationIdsStr.split(',');
            let presetId: string | null = null;
            for (const annotationId of annotationIds) {
              if (annotationId.startsWith('virtual-')) {
                // Format: virtual-{presetId(36)}-...
                const match = annotationId.match(/^virtual-([0-9a-f-]{36})-/);
                if (match) {
                  presetId = match[1];
                  break;
                }
              } else {
                const realAnn = annotations.find(a => a.id === annotationId);
                if (realAnn?.presetId) {
                  presetId = realAnn.presetId;
                  break;
                }
              }
            }
            if (presetId) {
              e.preventDefault();
              e.stopPropagation();
              onKeywordTap(presetId, {
                book: verse.ref.book,
                chapter: verse.ref.chapter,
                verse: verse.ref.verse,
              });
            }
          }
        }
      }
    }
  };

  return (
    <span 
      className={`verse inline group ${isSelected ? 'bg-scripture-accent/20 dark:bg-scripture-accent/40 rounded' : ''}`}
      data-verse={verse.ref.verse}
    >
      {/* Symbols before verse */}
      {symbolsBefore.map((sym, i) => (
        <span 
          key={`before-${i}`}
          className="symbol mr-1"
          style={{ color: sym.color ? getHighlightColorHex(sym.color) : undefined }}
        >
          <SymbolIcon symbol={sym.symbol} />
        </span>
      ))}

      {/* Verse number with menu */}
      {showVerseNumber && (
        <span className="relative inline-block">
          <span 
            className="verse-number cursor-pointer hover:text-scripture-text transition-colors relative inline-block"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (onVerseNumberClick) {
                onVerseNumberClick(verse.ref.verse);
              }
            }}
            title={onVerseNumberClick ? "Verse options" : undefined}
          >
            {verse.ref.verse}
          </span>
          {verseMenu}
        </span>
      )}

      {/* Verse text with styling */}
      <span 
        ref={verseContentRef}
        className={`verse-content${crossRefLensClass}`}
        data-original-text={plainTextForOffset}
        dangerouslySetInnerHTML={{ __html: content }}
        onClick={handleVerseContentClick}
      />

      {/* Symbols after verse */}
      {symbolsAfter.map((sym, i) => (
        <span 
          key={`after-${i}`}
          className="symbol ml-1"
          style={{ color: sym.color ? getHighlightColorHex(sym.color) : undefined }}
        >
          <SymbolIcon symbol={sym.symbol} />
        </span>
      ))}

      {/* Space between verses */}
      <span> </span>

      {/* Cross-reference popup */}
      {crossRefState && (
        <CrossReferencePopup
          refs={crossRefState.refs}
          onNavigate={onNavigate || (() => {})}
          onShowVerse={(ref) => {
            // Always use internal state for overlay
            setOverlayVerse(ref);
            // Also notify parent if needed for external tracking
            if (onShowVerse) {
              onShowVerse(ref);
            }
          }}
          onClose={() => setCrossRefState(null)}
          position={crossRefState.position}
        />
      )}

      {/* Verse overlay */}
      {overlayVerse && (
        <VerseOverlay
          verseRef={overlayVerse}
          onClose={() => {
            setOverlayVerse(null);
          }}
          onNavigate={onNavigate}
        />
      )}
    </span>
  );
}
