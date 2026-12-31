/**
 * Observation List Editor Component
 * 
 * Create or edit an observation list.
 */

import { useState, useMemo } from 'react';
import { useListStore } from '@/stores/listStore';
import { useMarkingPresetStore } from '@/stores/markingPresetStore';
import { useStudyStore } from '@/stores/studyStore';
import { useEffectiveStudyId } from '@/lib/effectiveStudy';
import { useBibleStore } from '@/stores/bibleStore';
import { filterPresetsByStudy } from '@/lib/studyFilter';
import { pluralize } from '@/lib/textUtils';
import type { ObservationList } from '@/types';
import { BIBLE_BOOKS, getBookById, presetMatchesBook } from '@/types';
import { Button, Modal, Input, DropdownSelect, Label } from '@/components/shared';
import { toast } from '@/stores/toastStore';

interface ListEditorProps {
  list?: ObservationList;
  onClose: () => void;
  onSave: () => void;
  inline?: boolean; // If true, render inline instead of as modal overlay
}

export function ListEditor({ list, onClose, onSave, inline = false }: ListEditorProps) {
  const { createList, updateList, autoPopulateFromKeyword } = useListStore();
  const { presets } = useMarkingPresetStore();
  const studies = useStudyStore(s => s.studies);
  const activeStudyId = useEffectiveStudyId();
  const { currentBook } = useBibleStore();
  const [title, setTitle] = useState(list?.title || '');
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(!!list?.title);
  const [selectedKeywordId, setSelectedKeywordId] = useState<string>(list?.keyWordId || '');
  // New lists default to the current study and book (book-scoped only, no chapter).
  const [selectedStudyId, setSelectedStudyId] = useState<string>(list ? (list.studyId ?? '') : (activeStudyId ?? ''));
  const [scopeBook, setScopeBook] = useState<string>(list ? (list.scope?.book ?? '') : (currentBook ?? ''));
  const [autoPopulate, setAutoPopulate] = useState(false);

  // Auto-generate title when keyword is selected (only if user hasn't manually typed a title)
  const handleKeywordChange = (presetId: string) => {
    setSelectedKeywordId(presetId);
    if (!titleManuallyEdited && presetId) {
      const preset = presets.find(p => p.id === presetId);
      const keyword = preset?.word;
      if (keyword) {
        const bookInfo = scopeBook ? getBookById(scopeBook) : (currentBook ? getBookById(currentBook) : null);
        const autoTitle = bookInfo
          ? `What I learn about ${keyword} in ${bookInfo.name}`
          : `What I learn about ${keyword}`;
        setTitle(autoTitle);
      }
    } else if (!titleManuallyEdited && !presetId) {
      setTitle('');
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      toast.error('Please enter a title for the list');
      return;
    }

    if (!selectedKeywordId) {
      toast.error('Please select a key word. Observation lists are about specific key words.');
      return;
    }

    // Lists are scoped to book only (no chapter)
    const scope = scopeBook ? { book: scopeBook } : undefined;

    let finalList: ObservationList;
    
    if (list) {
      // Update existing list
      const updated = {
        ...list,
        title: title.trim(),
        scope,
        keyWordId: selectedKeywordId,
        studyId: selectedStudyId || undefined,
      };
      await updateList(updated);
      finalList = updated;
    } else {
      // Create new list (keyWordId is now required)
      finalList = await createList(
        title.trim(),
        selectedKeywordId,
        scope,
        selectedStudyId || undefined
      );
    }

    // If auto-populate is enabled, populate from annotations
    if (autoPopulate) {
      const count = await autoPopulateFromKeyword(finalList.id, selectedKeywordId);
      if (count > 0) {
        toast.success(`Added ${pluralize(count, 'observation')} from marked instances.`);
      }
    }

    onSave();
  };

  // Keyword presets relevant to this list's context: only those with words,
  // scoped to the linked study (global + study keywords) and the selected book.
  // The currently-selected keyword is always kept so editing an out-of-scope list works.
  const keywordPresets = useMemo(() => {
    const withWords = presets.filter(p => p.word);
    const studyFiltered = filterPresetsByStudy(withWords, selectedStudyId || null);
    const scoped = scopeBook
      ? studyFiltered.filter(p => presetMatchesBook(p, scopeBook))
      : studyFiltered;

    if (selectedKeywordId && !scoped.some(p => p.id === selectedKeywordId)) {
      const current = withWords.find(p => p.id === selectedKeywordId);
      if (current) return [...scoped, current];
    }
    return scoped;
  }, [presets, selectedStudyId, scopeBook, selectedKeywordId]);

  const keywordOptions = useMemo(
    () => [
      { value: '', label: 'Select a key word...' },
      ...keywordPresets
        .slice()
        .sort((a, b) => (a.word ?? '').localeCompare(b.word ?? ''))
        .map(preset => ({
          value: preset.id,
          label: `${preset.word}${preset.symbol ? ` (${preset.symbol})` : ''}`,
        })),
    ],
    [keywordPresets]
  );

  const formContent = (
    <>
      {inline && (
        <div className="flex-shrink-0 mb-4">
          <h2 className="text-lg font-ui font-semibold text-scripture-text">
            {list ? 'Edit List' : 'Create Observation List'}
          </h2>
        </div>
      )}

      <div className={`${inline ? 'flex-1 min-h-0 overflow-y-auto p-4 space-y-4 custom-scrollbar pb-2' : 'space-y-4'}`}>
        <div className="space-y-4">
              {/* Title */}
              <Input
                id="list-title-input"
                label="List Title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setTitleManuallyEdited(true);
                }}
                placeholder="e.g., 'What I learn about God in John 1'"
                autoFocus
              />

              {/* Keyword (required) - List is about this keyword */}
              <div id="list-keyword-select">
                <DropdownSelect
                  label="Key word"
                  helpText="This list is about observations of this key word"
                  value={selectedKeywordId}
                  onChange={handleKeywordChange}
                  placeholder="Select a key word..."
                  options={keywordOptions}
                />
                {keywordPresets.length === 0 && (
                  <p className="mt-2 text-xs text-scripture-muted">
                    {presets.some(p => p.word)
                      ? 'No key words match this study and book. Try a different scope, or create a key word from the toolbar.'
                      : 'No key words yet. Create a key word first from the toolbar.'}
                  </p>
                )}
                {selectedKeywordId && !list && (
                  <div className="mt-2">
                    <label className="flex items-center gap-2 text-sm text-scripture-text">
                      <input
                        type="checkbox"
                        checked={autoPopulate}
                        onChange={(e) => setAutoPopulate(e.target.checked)}
                        className="rounded"
                      />
                      <span>Auto-populate from marked instances</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Link to Study (optional) */}
              <DropdownSelect
                label="Link to Study (optional)"
                value={selectedStudyId}
                onChange={setSelectedStudyId}
                options={[
                  { value: '', label: 'All Studies' },
                  ...studies.map(study => ({
                    value: study.id,
                    label: study.name
                  }))
                ]}
              />

              {/* Scope: book only (no chapter) */}
              <div>
                <Label>Scope (optional)</Label>
                <DropdownSelect
                  value={scopeBook}
                  onChange={setScopeBook}
                  options={[
                    { value: '', label: 'All books' },
                    ...BIBLE_BOOKS.map(book => ({
                      value: book.id,
                      label: book.name
                    }))
                  ]}
                />
                {scopeBook && (
                  <p className="mt-1 text-xs text-scripture-muted">List applies to the whole book.</p>
                )}
              </div>
        </div>
        
        {/* Extra padding at bottom to ensure last field is scrollable above save button */}
        {inline && <div className="h-4"></div>}
      </div>

      {/* Sticky Save/Cancel bar */}
      {inline ? (
        <div className="flex-shrink-0 p-4 border-t border-scripture-border/50 flex justify-center sm:justify-end gap-2 bg-scripture-surface z-10">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={!title.trim() || !selectedKeywordId}>{list ? 'Save' : 'Create'}</Button>
        </div>
      ) : (
        <div className="flex items-center justify-center sm:justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={!title.trim() || !selectedKeywordId}>{list ? 'Save' : 'Create'}</Button>
        </div>
      )}
    </>
  );

  if (inline) {
    return (
      <div className="flex flex-col flex-1 min-h-0">
        {formContent}
      </div>
    );
  }

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={list ? 'Edit List' : 'Create Observation List'}
      size="md"
      footer={
        <div className="flex items-center justify-center sm:justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={!title.trim() || !selectedKeywordId}>{list ? 'Save' : 'Create'}</Button>
        </div>
      }
    >
      {formContent}
    </Modal>
  );
}
