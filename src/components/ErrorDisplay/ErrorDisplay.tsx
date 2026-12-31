/**
 * Error Display Component
 * 
 * Global error display UI that shows errors from the Bible store.
 * Displays at the top of the app with dismiss functionality.
 */

import { WarningCircleIcon, XIcon } from '@phosphor-icons/react';
import { IconButton } from '@/components/shared';
import { useBibleStore } from '@/stores/bibleStore';

export function ErrorDisplay() {
  const { error, setError } = useBibleStore();

  if (!error) return null;

  return (
    <div className="fixed top-16 left-0 right-0 z-50 p-4 pointer-events-none">
      <div className="max-w-4xl mx-auto pointer-events-auto">
        <div className="bg-scripture-errorBg border border-scripture-error/30 rounded-lg shadow-lg backdrop-blur-sm p-4 flex items-start gap-3 animate-fade-in">
          <div className="flex-shrink-0 mt-0.5">
            <WarningCircleIcon size={20} className="text-scripture-error" aria-hidden />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-medium text-scripture-error mb-1">Error</div>
            <div className="text-sm text-scripture-errorText break-words">{error}</div>
          </div>
          <IconButton icon={XIcon} label="Dismiss error" onClick={() => setError(null)} className="-my-2 -mr-2" />
        </div>
      </div>
    </div>
  );
}
