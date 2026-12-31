/**
 * Translation Picker Component
 *
 * Simple picker for selecting from installed SWORD modules + ESV.
 */

import { CheckIcon, StarIcon, XIcon } from '@phosphor-icons/react';
import { useState, useEffect, type RefObject } from 'react';
import { type ApiTranslation, hasModuleStrongs } from '@/lib/bible-api';
import { getPreferences } from '@/lib/database';
import { useMultiTranslationStore } from '@/stores/multiTranslationStore';
import { ToolbarPopover, IconButton } from '@/components/shared';
import { confirmDialog } from '@/stores/confirmDialogStore';

interface TranslationPickerProps {
  translations: ApiTranslation[];
  activeView?: { translationIds: string[] } | null;
  onSelect: (translationId: string) => void;
  onClose: () => void;
  /** Toolbar button this popover anchors under (desktop). */
  triggerRef: RefObject<HTMLElement | null>;
}

export function TranslationPicker({
  translations,
  activeView,
  onSelect,
  onClose,
  triggerRef,
}: TranslationPickerProps) {
  const [favorites, setFavorites] = useState<Set<string>>(new Set());

  useEffect(() => {
    async function loadData() {
      try {
        const prefs = await getPreferences();
        setFavorites(new Set(prefs.favoriteTranslations || []));
      } catch (error) {
        console.error('Failed to load translation preferences:', error);
      }
    }
    loadData();
  }, []);

  const toggleFavorite = async (translationId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const prefs = await getPreferences();
      const current = prefs.favoriteTranslations || [];
      const isFav = current.includes(translationId);
      const updated = isFav
        ? current.filter((id: string) => id !== translationId)
        : [...current, translationId];

      const { updatePreferences } = await import('@/lib/database');
      await updatePreferences({ favoriteTranslations: updated });
      setFavorites(new Set(updated));
    } catch (error) {
      console.error('Failed to update favorites:', error);
    }
  };

  const selectedInMultiView = activeView?.translationIds || [];

  // Split into favorites first, then the rest
  const favoriteTranslations = translations.filter((t) => favorites.has(t.id));
  const otherTranslations = translations.filter((t) => !favorites.has(t.id));

  return (
    <ToolbarPopover
      triggerRef={triggerRef}
      alignment="center"
      width={384}
      label="Select translation"
      onClose={onClose}
      panelClassName="max-h-[70vh] flex flex-col"
    >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-scripture-border/30 flex-shrink-0">
          <h2 className="text-lg font-semibold text-scripture-text">Select Translation</h2>
          <IconButton icon={XIcon} label="Close" onClick={onClose} className="-mr-2" />
        </div>

        <div className="overflow-y-auto flex-1 custom-scrollbar p-4">
          {/* Selected translations */}
          {selectedInMultiView.length > 0 && (
            <div className="mb-4 pb-4 border-b border-scripture-border/30">
              <div className="flex items-center justify-between mb-3">
                <div className="text-sm font-medium text-scripture-text">
                  Selected ({selectedInMultiView.length}/3)
                </div>
                <button
                  onClick={async () => {
                    if (await confirmDialog({ title: 'Clear translations', message: 'Clear all selected translations?', confirmLabel: 'Clear All' })) {
                      await useMultiTranslationStore.getState().clearView();
                    }
                  }}
                  className="text-xs text-scripture-error hover:text-scripture-error/80 transition-colors"
                  aria-label="Clear all selected translations"
                >
                  Clear All
                </button>
              </div>
              <div className="space-y-1.5">
                {selectedInMultiView.map((id) => {
                  const translation = translations.find((t) => t.id === id);
                  if (!translation) return null;
                  return (
                    <div key={id} className="flex items-center justify-between px-3 py-2 bg-scripture-elevated rounded-lg">
                      <span className="text-sm font-medium text-scripture-text truncate">{translation.name}</span>
                      <button
                        onClick={() => onSelect(id)}
                        className="text-xs px-2 py-1 text-scripture-error hover:text-scripture-error/80 transition-colors flex-shrink-0"
                        aria-label={`Remove ${translation.name}`}
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {translations.length > 0 ? (
            <>
              {/* Favorites */}
              {favoriteTranslations.length > 0 && (
                <div className="mb-4">
                  <h4 className="text-[13px] font-ui font-medium text-scripture-muted mb-3 flex items-center gap-2">
                    <StarIcon size={16} weight="fill" aria-hidden />
                    Favorites
                  </h4>
                  <div className="space-y-1.5">
                    {favoriteTranslations.map((t) => (
                      <TranslationButton
                        key={t.id}
                        translation={t}
                        isSelected={selectedInMultiView.includes(t.id)}
                        isFavorite={true}
                        selectedCount={selectedInMultiView.length}
                        onSelect={onSelect}
                        onToggleFavorite={toggleFavorite}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* All translations */}
              {otherTranslations.length > 0 && (
                <div>
                  {favoriteTranslations.length > 0 && (
                    <h4 className="text-[13px] font-ui font-medium text-scripture-muted mb-3">
                      All Translations
                    </h4>
                  )}
                  <div className="space-y-1.5">
                    {otherTranslations.map((t) => (
                      <TranslationButton
                        key={t.id}
                        translation={t}
                        isSelected={selectedInMultiView.includes(t.id)}
                        isFavorite={false}
                        selectedCount={selectedInMultiView.length}
                        onSelect={onSelect}
                        onToggleFavorite={toggleFavorite}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-4 text-scripture-muted text-xs">
              No translations available. Download a Bible module in Settings.
            </div>
          )}
        </div>
    </ToolbarPopover>
  );
}

interface TranslationButtonProps {
  translation: ApiTranslation;
  isSelected: boolean;
  isFavorite: boolean;
  selectedCount: number;
  onSelect: (translationId: string) => void;
  onToggleFavorite: (translationId: string, e: React.MouseEvent) => void;
}

function TranslationButton({
  translation,
  isSelected,
  isFavorite,
  selectedCount,
  onSelect,
  onToggleFavorite,
}: TranslationButtonProps) {
  const isDisabled = !isSelected && selectedCount >= 3;

  return (
    <div
      className={`w-full px-3 py-2 rounded-lg transition-all duration-200 group
                ${isSelected
                  ? 'bg-scripture-accent text-scripture-onAccent shadow-sm'
                  : 'hover:bg-scripture-elevated hover:shadow-sm'}
                ${isDisabled ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => onSelect(translation.id)}
          disabled={isDisabled}
          className="flex-1 min-w-0 text-left text-sm font-ui flex items-center gap-2"
          title={translation.name}
          aria-label={`${isSelected ? 'Deselect' : 'Select'} ${translation.name}`}
        >
          <div className="flex-shrink-0 w-4 h-4 border-2 rounded border-current flex items-center justify-center" aria-hidden="true">
            {isSelected && (
              <CheckIcon size={12} weight="bold" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-medium truncate">{translation.name}</div>
          </div>
        </button>
        <div className="flex items-center gap-2 flex-shrink-0">
          {hasModuleStrongs(translation.id) && (
            <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${
              isSelected
                ? 'bg-scripture-bg/20 text-scripture-onAccent border-scripture-bg/30'
                : 'bg-scripture-info/15 text-scripture-info border-scripture-info/30'
            }`}>
              Strong's
            </span>
          )}
          <div className={`text-xs font-mono ${isSelected ? 'text-scripture-onAccent/80' : 'text-scripture-muted'}`}>
            {translation.abbreviation}
          </div>
          <button
            onClick={(e) => onToggleFavorite(translation.id, e)}
            className={`p-1 rounded transition-colors ${
              isFavorite
                ? 'text-scripture-warning'
                : isSelected
                  ? 'text-scripture-onAccent/60 opacity-100'
                  : 'text-scripture-muted [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
            }`}
            title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            aria-label={isFavorite ? `Remove ${translation.name} from favorites` : `Add ${translation.name} to favorites`}
            type="button"
          >
            <StarIcon size={18} weight={isFavorite ? 'fill' : 'regular'} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
