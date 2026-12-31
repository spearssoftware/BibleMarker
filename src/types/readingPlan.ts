export type ReadingPlanScope =
  | { kind: 'bible' }
  /** The whole Bible in the order events happened. */
  | { kind: 'chronological' }
  | { kind: 'ot' }
  | { kind: 'nt' }
  | { kind: 'book'; bookId: string };

export interface ReadingPlan {
  id: string;
  scope: ReadingPlanScope;
  days: number;
  /** Local calendar date `YYYY-MM-DD` on which day 1 is due. */
  startDate: string;
  scheduleVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * One row per completed day. A day is complete when its row exists, or when every
 * one of its chapters has a row in `reading_plan_chapters`.
 */
export interface ReadingPlanDay {
  /** `{planId}:{day}` */
  id: string;
  planId: string;
  /** 1-based day number */
  day: number;
  completedAt: Date;
  updatedAt: Date;
}

/** One row per finished chapter. Only days in progress need them; a day row covers all its chapters. */
export interface ReadingPlanChapter {
  /** `{planId}:{bookId}:{chapter}` */
  id: string;
  planId: string;
  bookId: string;
  chapter: number;
  completedAt: Date;
  updatedAt: Date;
}
