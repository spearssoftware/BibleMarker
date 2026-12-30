import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ReadingPlan, ReadingPlanChapter, ReadingPlanDay, ReadingPlanScope } from '@/types';
import {
  getAllReadingPlans,
  getAllReadingPlanChapters,
  getAllReadingPlanDays,
  saveReadingPlan,
  saveReadingPlanChapter,
  saveReadingPlanDay,
  deleteReadingPlanChapter,
  deleteReadingPlanDay,
  deleteReadingPlan,
} from '@/lib/database';
import {
  SCHEDULE_VERSION,
  generateSchedule,
  hasChapterRow,
  planProgress,
  readingPlanChapterId,
  readingPlanDayId,
  shiftedStartDate,
  todayLocal,
  withFinishedDays,
} from '@/lib/readingPlans';
import type { ChapterRef, PickedDay } from '@/lib/readingPlans';

/**
 * Every action writes to the database first and updates state only after the
 * write succeeds. A failed write throws and leaves state as it was; the caller
 * owns the "couldn't save" message. The exception is deletePlan, which is several
 * writes and so reloads from the database when it fails.
 */
interface ReadingPlanState {
  plans: ReadingPlan[];
  /** Completed days, including any whose chapters are all ticked. */
  dayRows: ReadingPlanDay[];
  chapterRows: ReadingPlanChapter[];
  loaded: boolean;
  /** The day last opened from a plan's screen, which may not be the plan's next one. Not persisted. */
  pickedDay: PickedDay | null;
  /** The local date on which the reader closed the "today's reading" prompt; per device. */
  promptDismissedOn: string | null;
  /** Whether the "today's reading" prompt is shown at all; per device. */
  promptEnabled: boolean;

  loadPlans: () => Promise<void>;
  createPlan: (scope: ReadingPlanScope, days: number, today?: string) => Promise<ReadingPlan>;
  /** Resolves true when a row was written, false when the day was already complete or is being completed. */
  completeDay: (planId: string, day: number) => Promise<boolean>;
  /** Also unticks the day's chapters. */
  uncompleteDay: (planId: string, day: number) => Promise<void>;
  /** Ticks or unticks one chapter; ticking the day's last completes it. Resolves true when it did. */
  setChapterRead: (planId: string, day: number, ref: ChapterRef, read: boolean) => Promise<boolean>;
  /** Moves the start date so the first incomplete day is due today. No-op unless the plan is behind. */
  shiftDates: (planId: string, today?: string) => Promise<void>;
  deletePlan: (planId: string) => Promise<void>;
  dismissPrompt: (today: string) => void;
  setPromptEnabled: (enabled: boolean) => void;
  pickDay: (picked: PickedDay) => void;
}

/** Day ids with a completion write in flight, so a second call cannot write the same row. */
const completing = new Set<string>();

/** Chapter ticks run one at a time, so each sees the last one's result when deciding if the day is done. */
let chapterWrites: Promise<unknown> = Promise.resolve();
function inTurn<T>(write: () => Promise<T>): Promise<T> {
  const result = chapterWrites.then(write);
  chapterWrites = result.catch(() => {});
  return result;
}

const chapterRow = (planId: string, ref: ChapterRef, completedAt: Date, updatedAt = completedAt): ReadingPlanChapter => ({
  id: readingPlanChapterId(planId, ref),
  planId,
  bookId: ref.bookId,
  chapter: ref.chapter,
  completedAt,
  updatedAt,
});

export const useReadingPlanStore = create<ReadingPlanState>()(
  persist(
    (set, get) => ({
      plans: [],
      dayRows: [],
      chapterRows: [],
      loaded: false,
      pickedDay: null,
      promptDismissedOn: null,
      promptEnabled: true,

      loadPlans: async () => {
        const [plans, dayRows, chapterRows] = await Promise.all([
          getAllReadingPlans(),
          getAllReadingPlanDays(),
          getAllReadingPlanChapters(),
        ]);
        set({ plans, dayRows: withFinishedDays(plans, dayRows, chapterRows), chapterRows, loaded: true });
      },

      createPlan: async (scope, days, today = todayLocal()) => {
        // Throws RangeError for a day count the selection cannot support, before anything is written.
        generateSchedule(scope, days);
        const now = new Date();
        const plan: ReadingPlan = {
          id: crypto.randomUUID(),
          scope,
          days,
          startDate: today,
          scheduleVersion: SCHEDULE_VERSION,
          createdAt: now,
          updatedAt: now,
        };
        await saveReadingPlan(plan);
        set({ plans: [...get().plans, plan] });
        return plan;
      },

      completeDay: async (planId, day) => {
        const plan = get().plans.find((p) => p.id === planId);
        if (!plan || !Number.isInteger(day) || day < 1 || day > plan.days) {
          throw new RangeError(`Day ${day} is not part of this reading plan.`);
        }
        const id = readingPlanDayId(planId, day);
        if (completing.has(id) || get().dayRows.some((row) => row.id === id)) return false;
        completing.add(id);
        try {
          const now = new Date();
          const row: ReadingPlanDay = { id, planId, day, completedAt: now, updatedAt: now };
          await saveReadingPlanDay(row);
          set({ dayRows: [...get().dayRows, row] });
          return true;
        } finally {
          completing.delete(id);
        }
      },

      uncompleteDay: (planId, day) =>
        inTurn(async () => {
          const id = readingPlanDayId(planId, day);
          const plan = get().plans.find((p) => p.id === planId);
          const chapters = plan ? (generateSchedule(plan.scope, plan.days)[day - 1]?.chapters ?? []) : [];
          for (const ref of chapters) {
            if (!hasChapterRow(get().chapterRows, planId, ref)) continue;
            const chapterId = readingPlanChapterId(planId, ref);
            await deleteReadingPlanChapter(chapterId);
            set({ chapterRows: get().chapterRows.filter((row) => row.id !== chapterId) });
          }
          await deleteReadingPlanDay(id);
          set({ dayRows: get().dayRows.filter((row) => row.id !== id) });
        }),

      setChapterRead: (planId, day, ref, read) =>
        inTurn(async () => {
          const plan = get().plans.find((p) => p.id === planId);
          const reading = plan && generateSchedule(plan.scope, plan.days)[day - 1];
          const isRef = (c: ChapterRef) => c.bookId === ref.bookId && c.chapter === ref.chapter;
          if (!reading?.chapters.some(isRef)) {
            throw new RangeError(`${ref.bookId} ${ref.chapter} is not part of day ${day} of this reading plan.`);
          }
          const others = reading.chapters.filter((c) => !isRef(c));
          const isTicked = (c: ChapterRef) => hasChapterRow(get().chapterRows, planId, c);
          const dayId = readingPlanDayId(planId, day);
          const dayRow = get().dayRows.find((row) => row.id === dayId);

          if (read) {
            if (dayRow || isTicked(ref)) return false;
            if (others.every(isTicked)) return get().completeDay(planId, day);
            const row = chapterRow(planId, ref, new Date());
            await saveReadingPlanChapter(row);
            set({ chapterRows: [...get().chapterRows, row] });
            return false;
          }

          if (dayRow) {
            // The day stood for all its chapters, so the ones that stay read need their own rows first.
            for (const other of others.filter((c) => !isTicked(c))) {
              const row = chapterRow(planId, other, dayRow.completedAt, new Date());
              await saveReadingPlanChapter(row);
              set({ chapterRows: [...get().chapterRows, row] });
            }
          }
          if (isTicked(ref)) {
            const id = readingPlanChapterId(planId, ref);
            await deleteReadingPlanChapter(id);
            set({ chapterRows: get().chapterRows.filter((row) => row.id !== id) });
          }
          if (dayRow) {
            await deleteReadingPlanDay(dayId);
            set({ dayRows: get().dayRows.filter((row) => row.id !== dayId) });
          }
          return false;
        }),

      shiftDates: async (planId, today = todayLocal()) => {
        const plan = get().plans.find((p) => p.id === planId);
        if (!plan) return;
        const progress = planProgress(plan, get().dayRows, today);
        if (progress.status !== 'active' || progress.daysBehind === 0) return;
        const startDate = shiftedStartDate(progress.day, today);
        if (startDate === plan.startDate) return;
        const updated: ReadingPlan = { ...plan, startDate, updatedAt: new Date() };
        await saveReadingPlan(updated);
        set({ plans: get().plans.map((p) => (p.id === planId ? updated : p)) });
      },

      deletePlan: async (planId) => {
        try {
          await deleteReadingPlan(planId);
        } catch (error) {
          // The delete is several writes; some may have landed, so show what the database holds.
          await get().loadPlans().catch(() => {});
          throw error;
        }
        set({
          plans: get().plans.filter((p) => p.id !== planId),
          dayRows: get().dayRows.filter((row) => row.planId !== planId),
          chapterRows: get().chapterRows.filter((row) => row.planId !== planId),
        });
      },

      pickDay: (pickedDay) => set({ pickedDay }),

      dismissPrompt: (today) => set({ promptDismissedOn: today }),

      // Turning it on asks to see it now, so an earlier "Hide until tomorrow" no longer holds.
      setPromptEnabled: (promptEnabled) => set(promptEnabled ? { promptEnabled, promptDismissedOn: null } : { promptEnabled }),
    }),
    {
      name: 'reading-plan-store',
      partialize: (state) => ({
        promptDismissedOn: state.promptDismissedOn,
        promptEnabled: state.promptEnabled,
      }),
    }
  )
);
