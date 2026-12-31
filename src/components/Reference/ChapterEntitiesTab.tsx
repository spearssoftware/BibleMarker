import { DisclosureCaret } from '@/components/shared';
import { useState } from 'react';
import { useBibleStore } from '@/stores/bibleStore';
import { useChapterEntities } from '@/hooks/useGnosis';

interface ChapterEntitiesTabProps {
  navigateToDetail: (type: string, slug: string) => void;
}

/** Convert a slug like "jesus-son-of-joseph" or "anger_of_god__the" to readable text */
function formatSlug(slug: string): string {
  const parts = slug
    .split('__')
    .map((part) =>
      part
        .split(/[-_]/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
    );
  if (parts.length > 1) parts.reverse();
  return parts.join(' ');
}

interface SectionProps {
  title: string;
  items: string[];
  type: string;
  onSelect: (type: string, slug: string) => void;
}

function Section({ title, items, type, onSelect }: SectionProps) {
  const [open, setOpen] = useState(true);

  return (
    <div>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[44px] w-full items-center gap-2 text-left font-ui"
      >
        <DisclosureCaret open={open} />
        <span className="flex-1 text-sm font-medium text-scripture-text">{title}</span>
        <span className="text-[13px] text-scripture-muted">{items.length}</span>
      </button>
      {open && (
        <div className="pb-2 pl-[22px]">
          {items.length === 0 ? (
            <p className="text-xs text-scripture-muted px-1 py-1">None found</p>
          ) : (
            items.map((slug) => (
              <button
                key={slug}
                onClick={() => onSelect(type, slug)}
                className="block min-h-[40px] w-full text-left text-sm text-scripture-text hover:text-scripture-accent transition-colors"
              >
                {formatSlug(slug)}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function ChapterEntitiesTab({ navigateToDetail }: ChapterEntitiesTabProps) {
  const { currentBook, currentChapter } = useBibleStore();
  const { entities, isLoading, error } = useChapterEntities(currentBook, currentChapter);

  if (isLoading) {
    return <div className="p-4 text-scripture-muted text-sm">Loading...</div>;
  }

  if (error) {
    return <div className="p-4 text-scripture-error text-sm">{error}</div>;
  }

  if (!entities) {
    return <div className="p-4 text-scripture-muted text-sm">No entities found</div>;
  }

  const total = entities.people.length + entities.places.length + entities.events.length + entities.topics.length;

  if (total === 0) {
    return <div className="p-4 text-scripture-muted text-sm">No entities found for this chapter</div>;
  }

  return (
    <div className="space-y-2">
      <Section title="People" items={entities.people} type="person" onSelect={navigateToDetail} />
      <Section title="Places" items={entities.places} type="place" onSelect={navigateToDetail} />
      <Section title="Events" items={entities.events} type="event" onSelect={navigateToDetail} />
      <Section title="Topics" items={entities.topics} type="topic" onSelect={navigateToDetail} />
    </div>
  );
}
