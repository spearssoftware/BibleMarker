/**
 * Cross Reference Popup Component
 * 
 * Displays cross-references when clicking on a cross-ref symbol.
 */

import { XIcon } from '@phosphor-icons/react';
import { IconButton } from '@/components/shared';
import { useEffect, useRef } from 'react';
import { parseVerseRef } from '@/types';
import { getBookById, formatVerseRef } from '@/types';
import type { VerseRef } from '@/types';

interface CrossReferencePopupProps {
  refs: string[]; // OSIS references (e.g., ["Gen.1.1", "Matt.5.3"])
  onNavigate: (ref: VerseRef) => void;
  onShowVerse?: (ref: VerseRef) => void; // Show verse in overlay instead of navigating
  onClose: () => void;
  position: { x: number; y: number };
}

export function CrossReferencePopup({ 
  refs, 
  onNavigate,
  onShowVerse,
  onClose,
  position 
}: CrossReferencePopupProps) {
  const popupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Close on click outside
    const handleClickOutside = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    // Close on escape key
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [onClose]);

  // Parse OSIS references to VerseRef objects
  const parsedRefs = refs
    .map(ref => {
      // OSIS refs can be comma-separated, handle ranges too
      // For now, just parse the first ref if there's a range
      const firstRef = ref.split(/[,\s-]/)[0].trim();
      const verseRef = parseVerseRef(firstRef);
      return verseRef ? { osisRef: firstRef, verseRef } : null;
    })
    .filter((ref): ref is { osisRef: string; verseRef: VerseRef } => ref !== null);

  if (parsedRefs.length === 0) {
    return null;
  }

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 z-40"
        data-chrome-ignore
        onClick={onClose}
      />
      
      {/* Popup */}
      <div
        ref={popupRef}
        className="fixed z-50 bg-scripture-surface border border-scripture-border/50 rounded-2xl shadow-2xl
                   p-4 min-w-[280px] max-w-[400px] max-h-[60vh] overflow-y-auto
                   animate-scale-in backdrop-blur-sm custom-scrollbar"
        style={{
          left: `${position.x}px`,
          top: `${position.y}px`,
          transform: 'translate(-50%, 0)',
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-[17px] font-ui font-semibold text-scripture-text">
            Cross-references
          </h4>
          <IconButton icon={XIcon} label="Close" onClick={onClose} className="-my-2 -mr-2" />
        </div>
        
        <div className="divide-y divide-scripture-border/40">
          {parsedRefs.map(({ osisRef, verseRef }, index) => {
            const bookInfo = getBookById(verseRef.book);
            const displayText = formatVerseRef(verseRef.book, verseRef.chapter, verseRef.verse);
            
            return (
              <button
                key={`${osisRef}-${index}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (onShowVerse) {
                    onShowVerse(verseRef);
                    // Delay closing to ensure state is set
                    setTimeout(() => onClose(), 50);
                  } else {
                    onNavigate(verseRef);
                    onClose();
                  }
                }}
                className="w-full min-h-[44px] py-2 text-left text-sm font-ui text-scripture-text"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{displayText}</span>
                  <span className="text-scripture-muted text-xs">{bookInfo?.testament || ''}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
