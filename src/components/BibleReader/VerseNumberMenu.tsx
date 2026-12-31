/**
 * Verse Number Menu Component
 *
 * Bottom sheet that appears when clicking on a verse number.
 * Shows options: add section heading, note, or time expression.
 */

import { useRef } from 'react';
import { ClockIcon, LinkIcon, ListPlusIcon, NotePencilIcon, TextHIcon, TranslateIcon } from '@phosphor-icons/react';
import { Button, SheetAction, SheetActionGroup } from '@/components/shared';

interface VerseNumberMenuProps {
  verseNum: number;
  onAddHeading?: () => void;
  onAddNote: () => void;
  onAddObservation?: () => void;
  onAddTimeExpression?: () => void;
  onCrossRefs?: () => void;
  onOriginalLanguage?: () => void;
  onClose: () => void;
}

export function VerseNumberMenu({
  verseNum,
  onAddHeading,
  onAddNote,
  onAddObservation,
  onAddTimeExpression,
  onCrossRefs,
  onOriginalLanguage,
  onClose
}: VerseNumberMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-scripture-scrim/20"
        data-chrome-ignore
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Bottom sheet */}
      <div
        ref={menuRef}
        className="fixed z-50 bottom-0 left-0 right-0 bg-scripture-surface shadow-2xl overflow-visible
                   rounded-t-3xl animate-slide-up-sheet pb-safe-bottom
                   sm:left-1/2 sm:-translate-x-1/2 sm:max-w-[400px]"
        role="menu"
        aria-label={`Options for verse ${verseNum}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="flex justify-center py-2">
          <div className="w-10 h-1 bg-scripture-border/50 rounded-full" />
        </div>
        {/* Verse chip */}
        <div className="px-4 pb-2 flex justify-center">
          <span className="font-ui text-[17px] font-semibold text-scripture-text">
            Verse {verseNum}
          </span>
        </div>
        <div className="flex flex-col min-w-0">
          <div className="p-2 space-y-1 px-4 pb-4">
            <SheetActionGroup title="Add">
              {onAddHeading && (
                <SheetAction
                  icon={TextHIcon}
                  label="Heading"
                  ariaLabel={`Heading before verse ${verseNum}`}
                  onSelect={() => {
                    onAddHeading();
                    onClose();
                  }}
                />
              )}
              <SheetAction
                icon={NotePencilIcon}
                label="Note"
                ariaLabel={`Note on verse ${verseNum}`}
                onSelect={() => {
                  onAddNote();
                  onClose();
                }}
              />
            </SheetActionGroup>

            {(onAddObservation || onAddTimeExpression) && (
              <SheetActionGroup title="Record">
                {onAddObservation && (
                  <SheetAction
                    icon={ListPlusIcon}
                    label="Observation"
                    ariaLabel={`Observation on verse ${verseNum}`}
                    onSelect={() => {
                      onAddObservation();
                      onClose();
                    }}
                  />
                )}
                {onAddTimeExpression && (
                  <SheetAction
                    icon={ClockIcon}
                    label="Time"
                    ariaLabel={`Time in verse ${verseNum}`}
                    onSelect={() => {
                      onAddTimeExpression();
                      onClose();
                    }}
                  />
                )}
              </SheetActionGroup>
            )}

            {(onCrossRefs || onOriginalLanguage) && (
              <SheetActionGroup title="Learn more">
                {onCrossRefs && (
                  <SheetAction
                    icon={LinkIcon}
                    label="Cross-references"
                    ariaLabel={`Cross-references for verse ${verseNum}`}
                    onSelect={() => {
                      onCrossRefs();
                      onClose();
                    }}
                  />
                )}
                {onOriginalLanguage && (
                  <SheetAction
                    icon={TranslateIcon}
                    label="Hebrew/Greek"
                    ariaLabel={`Hebrew/Greek for verse ${verseNum}`}
                    onSelect={() => {
                      onOriginalLanguage();
                      onClose();
                    }}
                  />
                )}
              </SheetActionGroup>
            )}

            <Button
              variant="ghost"
              fullWidth
              role="menuitem"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onClose();
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
