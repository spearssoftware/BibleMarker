/**
 * Studies settings tab — create/rename/scope/delete studies, set the active
 * study, export a single study's observation report as a PDF, and export all
 * study notes as a Markdown document. Loads studies from the store on mount.
 */

import { ExportIcon } from '@phosphor-icons/react';
import { useState, useEffect } from 'react';
import { BIBLE_BOOKS, getBookById, type Study } from '@/types';
import { saveStudyObservationPdf, openSavedPdf } from '@/lib/observation-pdf';
import { exportStudyData } from '@/lib/export';
import { Button, ConfirmationDialog, Input, DropdownSelect, Notice } from '@/components/shared';
import { useStudyStore } from '@/stores/studyStore';

export function StudiesSection() {
  const { studies, activeStudyId, loadStudies, createStudy, updateStudy, deleteStudy, setActiveStudy } = useStudyStore();
  const [newStudyName, setNewStudyName] = useState('');
  const [newStudyBook, setNewStudyBook] = useState<string>('');
  const [editingStudy, setEditingStudy] = useState<{ id: string; name: string; book?: string } | null>(null);
  const [confirmDeleteStudyId, setConfirmDeleteStudyId] = useState<string | null>(null);

  // Study PDF export state (per-study)
  const [exportingStudyPdfId, setExportingStudyPdfId] = useState<string | null>(null);
  const [studyPdfError, setStudyPdfError] = useState<string | null>(null);

  // Study Markdown export state (all studies)
  const [isExportingStudy, setIsExportingStudy] = useState(false);
  const [studyExportError, setStudyExportError] = useState<string | null>(null);
  const [studyExportSuccess, setStudyExportSuccess] = useState<string | boolean>(false);

  useEffect(() => {
    loadStudies();
  }, [loadStudies]);

  // Export a single study's observation report PDF, scoped to that study.
  const handleExportStudyPdf = async (study: Study) => {
    setExportingStudyPdfId(study.id);
    setStudyPdfError(null);
    try {
      const result = await saveStudyObservationPdf(study);
      // On success the saved PDF opens in the system viewer — that's the feedback.
      if ('path' in result) await openSavedPdf(result.path).catch(() => {});
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to export study PDF';
      setStudyPdfError(`${study.name}: ${msg}`);
    } finally {
      setExportingStudyPdfId(null);
    }
  };

  // Export all study notes as a single Markdown document.
  const handleExportStudy = async () => {
    setIsExportingStudy(true);
    setStudyExportError(null);
    setStudyExportSuccess(false);

    try {
      const result = await exportStudyData();
      setStudyExportSuccess(result || true);
      setTimeout(() => {
        setStudyExportSuccess(false);
      }, 3000);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to export study data';
      if (msg !== 'Export cancelled') {
        setStudyExportError(msg);
      }
    } finally {
      setIsExportingStudy(false);
    }
  };

  return (
    <div role="tabpanel" id="settings-tabpanel-studies" aria-labelledby="settings-tab-studies">
      <ConfirmationDialog
        isOpen={confirmDeleteStudyId != null}
        title="Delete Study"
        message="Are you sure you want to delete this study? This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={async () => {
          if (!confirmDeleteStudyId) return;
          const id = confirmDeleteStudyId;
          setConfirmDeleteStudyId(null);
          await deleteStudy(id);
        }}
        onCancel={() => setConfirmDeleteStudyId(null)}
        destructive
      />
      <div className="space-y-0">
        <div className="py-4">
          <h3 className="text-base font-ui font-semibold text-scripture-text mb-4">Create New Study</h3>
          <div className="space-y-3">
            <Input
              type="text"
              value={newStudyName}
              onChange={(e) => setNewStudyName(e.target.value)}
              placeholder="Study name (e.g., 'John - Character Study')"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newStudyName.trim()) {
                  createStudy(newStudyName.trim(), newStudyBook || undefined).then(() => {
                    setNewStudyName('');
                    setNewStudyBook('');
                  });
                }
              }}
            />
            <DropdownSelect
              value={newStudyBook}
              onChange={(value) => setNewStudyBook(value)}
              options={[
                { value: '', label: 'All books' },
                ...BIBLE_BOOKS.map(book => ({ value: book.id, label: book.name }))
              ]}
            />
            <Button fullWidth
              onClick={() => {
                if (!newStudyName.trim()) return;
                createStudy(newStudyName.trim(), newStudyBook || undefined).then(() => {
                  setNewStudyName('');
                  setNewStudyBook('');
                });
              }}
              disabled={!newStudyName.trim()}
            >
              Create Study
            </Button>
          </div>
        </div>

        <hr className="border-scripture-border/40" />

        <div className="py-4">
          <h3 className="text-base font-ui font-semibold text-scripture-text mb-4">Your Studies</h3>
          {studyPdfError && (
            <p className="text-sm text-scripture-error mb-3">{studyPdfError}</p>
          )}
          <div className="py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <div className="font-medium text-scripture-text break-words">My Bible</div>
                {activeStudyId === null && (
                  <span className="text-[13px] font-medium text-scripture-accent">Active</span>
                )}
              </div>
              <div className="text-sm text-scripture-muted">Marks you make in Read go here.</div>
            </div>
            {activeStudyId !== null && (
              <div className="flex items-center gap-2 flex-wrap sm:flex-shrink-0">
                <Button aria-label="Set My Bible active" onClick={() => setActiveStudy(null)}>Set Active</Button>
              </div>
            )}
          </div>
          {studies.length === 0 ? (
            <p className="text-scripture-muted text-sm">No studies yet. Create one above to get started.</p>
          ) : (
            <div className="divide-y divide-scripture-border/40 border-t border-scripture-border/40">
              {studies.map(study => (
                <div
                  key={study.id}
                  className="py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  {editingStudy?.id === study.id ? (
                    <div className="flex-1 space-y-2">
                      <Input
                        type="text"
                        value={editingStudy.name}
                        onChange={(e) => setEditingStudy({ ...editingStudy, name: e.target.value })}
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            updateStudy({ ...study, name: editingStudy.name.trim(), book: editingStudy.book }).then(() => setEditingStudy(null));
                          } else if (e.key === 'Escape') {
                            setEditingStudy(null);
                          }
                        }}
                      />
                      <DropdownSelect
                        value={editingStudy.book || ''}
                        onChange={(value) => setEditingStudy({ ...editingStudy, book: value || undefined })}
                        options={[
                          { value: '', label: 'All books' },
                          ...BIBLE_BOOKS.map(book => ({ value: book.id, label: book.name }))
                        ]}
                      />
                      <div className="flex justify-center sm:justify-end gap-2">
                        <Button variant="ghost" onClick={() => setEditingStudy(null)}>Cancel</Button>
                        <Button onClick={() => updateStudy({ ...study, name: editingStudy.name.trim(), book: editingStudy.book }).then(() => setEditingStudy(null))}>Save</Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <div className="font-medium text-scripture-text break-words">{study.name}</div>
                          {activeStudyId === study.id && (
                            <span className="text-[13px] font-medium text-scripture-accent">Active</span>
                          )}
                        </div>
                        <div className="text-sm text-scripture-muted">
                          {study.book ? `Scoped to: ${getBookById(study.book)?.name || study.book}` : 'All books'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap sm:flex-shrink-0">
                        {activeStudyId !== study.id && (
                          <Button
                            onClick={() => setActiveStudy(study.id)}
                            aria-label={`Set ${study.name} active`}
                          >
                            Set Active
                          </Button>
                        )}
                        <Button variant="secondary"
                          onClick={() => handleExportStudyPdf(study)}
                          disabled={exportingStudyPdfId === study.id}
                          title="Export this study's observations as a PDF"
                        >
                          {exportingStudyPdfId === study.id ? 'Exporting…' : 'Export PDF'}
                        </Button>
                        <Button variant="secondary"
                          onClick={() => setEditingStudy({ id: study.id, name: study.name, book: study.book })}
                        >
                          Edit
                        </Button>
                        <Button variant="ghost" size="sm" className="!text-scripture-errorText"
                          onClick={() => setConfirmDeleteStudyId(study.id)}
                        >
                          Delete
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <hr className="border-scripture-border/40" />

        {/* Export study notes (all studies, Markdown) */}
        <div className="py-4">
          <h3 className="text-base font-ui font-semibold text-scripture-text mb-1">Export study notes</h3>
          <p className="text-sm text-scripture-muted mb-4">
            Save all your study notes (observations, interpretations, and applications) as a readable Markdown document, organized by book and chapter. For a single study as a PDF, use Export PDF above.
          </p>

          <Button fullWidth className="flex items-center justify-center gap-2"
            onClick={handleExportStudy}
            disabled={isExportingStudy}
          >
            {isExportingStudy ? (
              <>
                <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin"></div>
                <span>Exporting...</span>
              </>
            ) : (
              <>
                <ExportIcon size={18} aria-hidden />
                <span>Export Study Notes (Markdown)</span>
              </>
            )}
          </Button>

          {studyExportSuccess && (
            <Notice tone="success" className="mt-3">
              Study notes exported successfully!{typeof studyExportSuccess === 'string' && (
                <> Saved to Documents/{studyExportSuccess}</>
              )}
            </Notice>
          )}

          {studyExportError && (
            <Notice tone="error" className="mt-3">
              {studyExportError}
            </Notice>
          )}
        </div>
      </div>
    </div>
  );
}
