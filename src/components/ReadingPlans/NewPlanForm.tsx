import { useRef, useState, type FormEvent } from 'react';
import { BIBLE_BOOKS } from '@/types';
import type { ReadingPlanScope } from '@/types';
import { Button, Input, ReadOnlyField, SegmentedControl, Select } from '@/components/shared';
import { FORM_GROUP_SPACING, Label } from '@/components/shared/Form';
import { useBibleStore } from '@/stores/bibleStore';
import { chapterCount as countChapters } from '@/lib/readingPlans';
import { startPlan } from './planActions';
import { chaptersPerDayLabel } from './chaptersPerDay';
import { defaultDays, suggestedDays } from './suggestedDays';

type Kind = Exclude<ReadingPlanScope['kind'], 'chronological'>;
type Order = 'book' | 'chronological';

const KIND_OPTIONS: { value: Kind; label: string }[] = [
  { value: 'bible', label: 'Whole Bible' },
  { value: 'ot', label: 'Old Testament' },
  { value: 'nt', label: 'New Testament' },
  { value: 'book', label: 'One book' },
];

const ORDER_OPTIONS: { value: Order; label: string }[] = [
  { value: 'book', label: 'Book by book' },
  { value: 'chronological', label: 'Chronological' },
];

const BOOK_OPTIONS = BIBLE_BOOKS.map((book) => ({ value: book.id, label: book.name }));

interface NewPlanFormProps {
  initialScope?: ReadingPlanScope;
  onCancel: () => void;
  onCreated: () => void;
}

export function NewPlanForm({ initialScope, onCancel, onCreated }: NewPlanFormProps) {
  const [kind, setKind] = useState<Kind>(
    !initialScope || initialScope.kind === 'chronological' ? 'bible' : initialScope.kind
  );
  const [order, setOrder] = useState<Order>(initialScope?.kind === 'chronological' ? 'chronological' : 'book');
  const [bookId, setBookId] = useState(() =>
    initialScope?.kind === 'book' ? initialScope.bookId : useBibleStore.getState().currentBook
  );
  // What the reader typed or tapped for this selection; until then the default shows.
  const [typedDays, setTypedDays] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);

  const chronological = kind === 'bible' && order === 'chronological';
  const scope: ReadingPlanScope =
    kind === 'book' ? { kind, bookId } : { kind: chronological ? 'chronological' : kind };
  const chapterCount = countChapters(scope);
  const daysText = typedDays ?? String(defaultDays(scope));
  const days = Number(daysText);
  const valid = /^\d+$/.test(daysText) && days >= 1 && days <= chapterCount;
  const showError = daysText !== '' && !valid;
  const chips = suggestedDays(scope);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || submittingRef.current) return;
    submittingRef.current = true;
    setSaving(true);
    const ok = await startPlan(scope, days);
    submittingRef.current = false;
    setSaving(false);
    if (ok) onCreated();
  };

  return (
    <form onSubmit={handleSubmit} className={FORM_GROUP_SPACING}>
      <div className="space-y-1">
        <Label>What to read</Label>
        <SegmentedControl
          ariaLabel="What to read"
          columns={2}
          options={KIND_OPTIONS}
          value={kind}
          onChange={(value) => {
            if (value === kind) return;
            setKind(value);
            setTypedDays(null);
          }}
        />
      </div>

      {kind === 'bible' && (
        <div className="space-y-1">
          <Label>Order</Label>
          <SegmentedControl ariaLabel="Order" columns={2} options={ORDER_OPTIONS} value={order} onChange={setOrder} />
          {chronological && (
            <p className="text-sm text-scripture-muted">
              Follows events in time, so each day can mix books. Some dates are uncertain; those follow tradition.
            </p>
          )}
        </div>
      )}

      {kind === 'book' && (
        <Select
          label="Book"
          options={BOOK_OPTIONS}
          value={bookId}
          onChange={(e) => {
            setBookId(e.target.value);
            setTypedDays(null);
          }}
        />
      )}

      <Input
        label="How many days"
        type="number"
        inputMode="numeric"
        min={1}
        max={chapterCount}
        value={daysText}
        onChange={(e) => setTypedDays(e.target.value)}
        error={showError ? `Choose between 1 and ${chapterCount} days.` : undefined}
      />

      {chips.length > 0 && (
        <div role="group" aria-label="Suggested days" className="flex flex-wrap gap-2">
          {chips.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={daysText === String(value)}
              onClick={() => setTypedDays(String(value))}
              className={`min-h-[44px] px-3 py-1.5 text-sm font-ui rounded-lg transition-colors ${
                daysText === String(value)
                  ? 'bg-scripture-accent text-scripture-onAccent'
                  : 'bg-scripture-elevated text-scripture-text hover:bg-scripture-border/50'
              }`}
            >
              {value}
            </button>
          ))}
        </div>
      )}

      <ReadOnlyField label="Start" value="Today" />

      {valid && <p className="text-sm text-scripture-muted">{chaptersPerDayLabel(chapterCount, days)}</p>}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!valid || saving}>
          Start plan
        </Button>
      </div>
    </form>
  );
}
