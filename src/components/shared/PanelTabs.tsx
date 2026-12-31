/**
 * PanelTabs
 *
 * The strip of worded tabs at the top of a side panel. It scrolls sideways when
 * the words don't fit, and keeps the selected tab in view.
 */

import { useEffect, useRef } from 'react';

export interface PanelTab<T extends string> {
  id: T;
  label: string;
}

interface PanelTabsProps<T extends string> {
  tabs: readonly PanelTab<T>[];
  /** The selected tab, or null while something other than a tab is showing. */
  active: T | null;
  onChange: (id: T) => void;
  /** Ids are `<idPrefix>-tab-<id>` and `<idPrefix>-tabpanel-<id>`. */
  idPrefix: string;
  ariaLabel: string;
}

export function PanelTabs<T extends string>({ tabs, active, onChange, idPrefix, ariaLabel }: PanelTabsProps<T>) {
  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const strip = stripRef.current;
    const tab = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!strip || !tab) return;
    // Moves only the strip; scrollIntoView would also scroll the page behind it.
    const left = tab.offsetLeft - strip.offsetLeft;
    if (left < strip.scrollLeft || left + tab.offsetWidth > strip.scrollLeft + strip.clientWidth) {
      strip.scrollLeft = left - (strip.clientWidth - tab.offsetWidth) / 2;
    }
  }, [active]);

  return (
    <div
      ref={stripRef}
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-shrink-0 gap-1 overflow-x-auto px-3 py-1 scrollbar-none"
    >
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`${idPrefix}-tabpanel-${tab.id}`}
            onClick={() => onChange(tab.id)}
            className="group flex h-11 flex-shrink-0 items-center font-ui text-sm font-medium"
          >
            <span
              className={`flex h-9 items-center whitespace-nowrap rounded-full px-3.5 transition-colors ${
                selected
                  ? 'bg-scripture-accent text-scripture-onAccent'
                  : 'text-scripture-muted group-hover:bg-scripture-elevated group-hover:text-scripture-text'
              }`}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
