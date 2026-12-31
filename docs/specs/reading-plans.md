# Reading plans

Status: Reviewed
Date: 2026-11-13
Summary: A reader can start a plan to read a book, a testament or the whole Bible in a chosen number of days, see today's reading, mark days complete, and catch up without being scolded.

This is Phase 4 of the three-modes roadmap. It builds on Phase 3 (`docs/specs/read-mode.md`). It was written without an interview, on the owner's instruction to proceed on the roadmap's recommendations; every choice not taken from the approved roadmap is marked "agent default" in Decisions.

## Problem and goals

The app has no way to read toward a goal. It has no home for plans such as "John in 30 days" or "the Bible in a year".

Goals:

1. Start a plan in a few taps: what to read, how many days.
2. Always know today's reading and get to it in one tap.
3. Mark a day complete by hand; undo it by hand.
4. Fall behind without penalty: no streaks, no "missed" counts, one action to move the dates.
5. Progress follows the reader's account to their other devices, and two devices marking different days while offline both keep their marks.

Ships as three stacked PRs into `discovery`:

- **4a.** Schedule generator, the two tables, store, sync and backup.
- **4b.** The plan screens: list, new plan, plan detail.
- **4c.** The in-reader actions, and telemetry.

## Non-goals

Deferred:

- Fixed plans (M'Cheyne, topical). The tables allow them later.
- Reminders and notifications.
- Streaks, badges, statistics.
- Sharing a plan or reading with others.
- Marking a day complete automatically from scrolling or time spent.
- Pausing a plan (moving the dates covers it).

Out of scope for good:

- Any wording that counts missed days or resets progress.

## Users and flows

Plans live in Plan mode, between Read and Study in the top bar's mode switch. Read and Study show nothing about plans.

### Amendment, 2026-12-31: Plan mode

Decided by the owner before 4.0.0 shipped: with a plan active, plan information was always on the page in Read, even after the day was finished. Where this section and the rest of the spec differ, this section wins. It replaces the side panel, the "Today's reading" prompt and its switches, the Settings tab, the ⋯ menu item and the strip above the text.

The plan page:

- Choosing Plan opens the plan page over the text, which keeps its place. The app starts on it when it was last left in Plan.
- With no plan it is headed "Start a reading plan" and offers "Whole Bible" (365 days), "Chronological Bible" (365), "New Testament" (90) and "John" (21), each opening the form filled in, plus "Choose my own".
- With a reading due it is headed "Today's reading": the plan's name and day, up to five days around it, the chapters with their checkboxes and "Start reading". When behind it also shows "{k} days behind" and "Shift my dates".
- Once the day is complete it is headed "Done for today" and shows the next reading, with "Tomorrow" or its date, and "Read ahead".
- With several plans they are stacked, those with a reading due first.
- "My plans" lists every plan. "See all days", or a day in the row, opens the plan's detail.
- On the page the top bar has only search, the mode switch and ⋯ with Settings. The chapter arrows and chapter keys are off.

Reading from a plan:

- "Start reading", "Read ahead" or a chapter's name opens the text, still in Plan. It behaves like Read, including the Discover handle.
- The end of the chapter shows "Continue to {Book} {chapter}" or "Mark day {d} complete". Completing the day returns to the plan page, unless another plan still has that chapter to finish.
- Choosing Plan again returns to the plan page. Choosing Read or Study keeps the chapter and drops everything about plans.

### Amendment, 2026-12-31: chronological order and default days

Asked for by the owner. Where this section and the rest of the spec differ, this section wins.

Chronological order:

- "Whole Bible" in the form has an "Order": "Book by book" or "Chronological". The plan is named "Chronological Bible in {n} days" and may take any number of days the whole Bible may.
- Its scope is `{ kind: 'chronological' }`. Nothing else about the stored or synced data changes. A build without this scope lists the plan as needing a newer version.
- The order is a list of whole chapters in `src/lib/readingPlans/chronological.ts`, each used once, split into days by the same rule as every plan. Moving a chapter would move the days of started plans, so the list is frozen once released.
- To correct the order later, add a second list under a new scope kind, such as `chronological-2`, and have the form create that kind. Keep the first list and kind, so started plans keep their days. Versions that don't know the new kind list those plans as needing a newer version. Don't add a field to the existing kind instead: older versions would ignore it and show the wrong days.
- A day whose chapters do not follow on is labelled as a list: "1 Samuel 23; Psalms 54, 11–13".
- The order is the app's own, not a published plan. It follows the reigns and years the text names, parallel accounts and psalm headings. Where the text gives no date:

| Placed | Where | Why, and the main alternative |
|---|---|---|
| Job | After Genesis 11 | Its patriarchal setting; the date of writing is disputed |
| 1 Chronicles 1–9 | Before 1 Samuel | The family lines lead up to Saul and are kept together; some lists run past the exile |
| Psalms with no dated heading | By author or theme: David's life, the temple singers, the exile, the return | Most have no agreed date |
| Joel | Reign of Joash | Traditional early date; many scholars place it after the exile |
| Obadiah | After Jerusalem's fall in 586 BC | Edom's conduct in verses 10–14; some date it to about 845 BC |
| Isaiah 40–66 | With Isaiah, under Hezekiah | One prophet, by tradition; many scholars place it in and after the exile |
| Proverbs 25–31 | Hezekiah's reign | 25:1; chapters 30–31 are undated |
| Daniel | By the reigns it names | Many scholars date its writing to the second century BC |
| John 5 and 7–11 | Among the other Gospels, by the feasts John names | John 5's feast is unnamed |
| Galatians | After Acts 14 | Early date; others place it around Acts 19 |
| James | After Acts 12 | Early date; others place it in the 60s |
| Hebrews, 2 Peter, Jude, John's letters | After Acts, Revelation last | Undated; the traditional order |

- Chapters are never split, so a chapter spanning several events (2 Chronicles 36, 1 Kings 22, Luke 9) sits at one of them.

Default days:

- "How many days" is never empty when the form opens. One book gets a chapter a day up to 31 days (Jude 1, Ruth 4, John 21, Genesis and Psalms 31), the New Testament 90, the Old Testament 270 and the whole Bible 365; the last three are about the same pace.
- A typed number stays until "What to read" or the book changes, which fills in the new default. Changing the order keeps it, since the chapters are the same.
- The chips are the default and its alternatives: whole Bible 90, 180, 365; Old Testament 90, 180, 270; New Testament 30, 90, 180; a book 7, 14 and its default. When only the default fits, no chips show.

### Starting a plan

1. A suggested plan, "Choose my own" or "New plan" opens the form.
2. The form asks:
   - "What to read": "Whole Bible", "Old Testament", "New Testament", "One book". Choosing "One book" shows a book list.
   - "How many days": a number field. Suggested values are offered as chips: for the whole Bible "90", "180", "365"; for a testament "30", "90", "180"; for a book "7", "14", "30", limited to values the selection allows. A selection with fewer chapters than its smallest suggestion (a one-chapter book) shows no chips.
   - "Start": "Today" (the only option in this phase).
   - A preview line: "About {n} chapters a day" (rounded to one decimal place, or "1 chapter a day").
   - Buttons "Start plan" (primary) and "Cancel" (secondary).
3. The number of days must be a whole number from 1 to the number of chapters in the selection. Outside that range the field shows "Choose between 1 and {max} days." and "Start plan" is disabled.
4. The plan's name is generated: "{selection} in {n} days" ("John in 30 days", "Whole Bible in 365 days", "New Testament in 90 days"). With 1 day: "{selection} in 1 day".
5. More than one plan can be active. Starting the same selection twice is allowed.

### The plan list

Each plan is a card showing its name, "Day {d} of {n}" for the first incomplete day, that day's reading ("John 5–6"), and a button "Start reading" that goes to the first unread chapter of that day. A finished plan shows "Finished" and no button. Plans are listed with unfinished ones first, newest first within each group.

If the first incomplete day was due before today, the card also shows "{k} days behind" (or "1 day behind") and a secondary button "Shift my dates". Pressing it moves the plan so that day is due today; the line disappears. Nothing is marked or unmarked.

### Plan detail

Reworked 2026-12-29 from a list of checkboxes, after the owner pointed to YouVersion's plan screen.

Tapping a card's name, "See all days" or a day on the plan page opens the plan:

- A row of days that scrolls sideways, each with its number, due date ("Today" for today) and ✓ when complete. It opens on the first incomplete day, centered; any day can be picked.
- The day's chapters, each with a checkbox; tapping a chapter's name opens it.
- When the plan is behind, "{k} days behind" with "Shift my dates".
- Fixed at the bottom: a checkbox "Day {d} complete" for the whole day and the primary button "Start reading". Days can be completed in any order.

Chapters: ticking a day's last unread chapter completes the day. Unticking a chapter of a completed day reopens it and keeps the others read. Unmarking a day unticks all its chapters. "Continue to {Book} {chapter}" at the end of a chapter ticks the chapter being left. "Start reading" and "Read ahead" open the day's first unread chapter, or its first chapter when the day is complete.

A day opened from here counts as the current day on its own chapters, so the chapter's end shows "Mark day {d} complete" even out of order. That lasts until the day is complete or the app closes.

Below the chapters, a destructive button "Delete plan" asks "Delete this plan? Your marks and notes in the text are not affected." with "Delete" and "Cancel".

### In the reader (4c)

In Plan mode, when the open chapter belongs to the first incomplete day of a plan, the end of the chapter shows:

- if the day has a later unread chapter: a primary button "Continue to {Book} {chapter}";
- otherwise: a primary button "Mark day {d} complete", which returns to the plan page.

If the chapter belongs to the current day of more than one plan, the actions are shown for each, stacked, in the list order and under the plan's name. With two or three translations side by side they appear once, across the full width.

When the open chapter is not part of any plan's current day, nothing is shown.

## Data and interfaces

### The schedule

A plan's days are computed, not stored, from its selection and number of days:

- The selection is the list of chapters in canonical order: all 66 books, the Old Testament (Genesis–Malachi), the New Testament (Matthew–Revelation), or one book.
- Days are contiguous runs of whole chapters; every day has at least one chapter.
- Balance uses `KJV_VERSE_COUNTS` (`src/types/bible.ts`), which covers all 1,189 chapters. With `C` chapters, `total` verses and `n` days, day `d` (1-based, `d < n`) ends at a chapter index `e` chosen from the range `previous end + 1 … C − (n − d)` only, so every day has at least one chapter and enough are left for the remaining days. Within that range it is the chapter whose cumulative verse count `cum(e)` minimises `|cum(e) × n − d × total|` (integers, so no rounding); on a tie the earlier chapter wins. The last day takes the rest. Worked example, chapters of 10, 10 and 30 verses: into 2 days gives [1–2], [3]; into 3 days gives [1], [2], [3].
- The rule is version 1. Each plan records `scheduleVersion: 1` so a later change to the rule cannot move the days of an existing plan.

### Tables

Three tables, all synced, cleared on reset, in backups and not study-scoped. `SCHEMA_VERSION` 12 adds the first two and 13 the third.

`reading_plans`, one row per plan:

| Field | Meaning |
|---|---|
| `id` | UUID |
| `scope` | `{ kind: 'bible' }`, `{ kind: 'chronological' }`, `{ kind: 'ot' }`, `{ kind: 'nt' }` or `{ kind: 'book', bookId }`, where `bookId` is a `BIBLE_BOOKS` id such as `'Gen'` |
| `days` | whole number ≥ 1 |
| `startDate` | local calendar date `YYYY-MM-DD` on which day 1 is due |
| `scheduleVersion` | `1` |
| `createdAt`, `updatedAt` | timestamps |

`reading_plan_days`, one row per completed day:

| Field | Meaning |
|---|---|
| `id` | `{planId}:{day}` |
| `planId` | the plan |
| `day` | 1-based day number |
| `completedAt` | timestamp |
| `updatedAt` | timestamp |

`reading_plan_chapters` (added 2026-12-29, schema 13), one row per finished chapter of a day in progress:

| Field | Meaning |
|---|---|
| `id` | `{planId}:{bookId}:{chapter}` |
| `planId`, `bookId`, `chapter` | the chapter |
| `completedAt`, `updatedAt` | timestamps |

A day is complete when its row exists or when all its chapters have rows. The second case arises when two devices each finish part of a day offline; it is worked out on load and nothing is written for it. A day row stands for all its chapters, so days completed before schema 13 need no conversion. Unmarking deletes the day's row and its chapters' rows. Completing or unmarking a day never writes the plan row. Deleting a plan deletes the plan row and the day and chapter rows this device has, each logged for sync.

Sync is whole-row, newest wins by the row's update time (not `completedAt`). "Shift my dates" rewrites only `startDate` on the plan row. Because each completed day is its own row with an id both devices compute the same way, two devices completing different days offline both survive, and both completing the same day converge on one row.

### Dates

"Today" is the device's local calendar date. Day `d` is due on `startDate + (d − 1)` days, computed on calendar fields (year, month, day), never by adding milliseconds, so daylight-saving changes cannot shift a date. A plan is behind by `today − dueDate(first incomplete day)` days when that is positive. Dates are compared as calendar dates, never as instants, so a change of time zone cannot move a day by more than the calendar does.

### Devices on an older version

An older app version skips sync entries for tables it does not know and still advances past them (`sync-engine.ts`, the `SYNCED_TABLES` checks and the watermark update). After such a device upgrades, the skipped rows are never replayed, and compaction may have removed their journal entries, leaving them only in a peer's latest snapshot.

Required: after upgrading, the device ends up with the plans and completed days written while it was old, without the user doing anything.

Mechanism (chosen for safety over the alternative of clearing every sync watermark, which re-applies every table and can bring back rows this device deleted): the device records which synced tables it has already caught up on. When the set of synced tables contains one it has not recorded, the next successful sync reads every peer's remaining journals and then its latest snapshot (journals first, so a peer compacting in between cannot hide rows), from the beginning. Changes are gathered across all devices and only the newest change per row is applied, through the normal newest-wins path (on a tie a delete wins), so a delete on one device is not undone by an older upsert from another. Only the rows of the new tables are touched and watermarks are left alone. The table is recorded as caught up only after that succeeds. A failed catch-up is retried with a growing delay (1 minute, doubling up to 1 hour; a manual "Sync now" still pulls normally). A device that has synced before but has no readable record is treated as having known only the tables that existed before reading plans. This is generic: it also covers tables added in future versions.

Known limits: a row deleted on a device whose delete entry has since been compacted away can come back if another device's latest snapshot still contains it (the reader can delete it again). A device downgraded to an older version and upgraded again is not caught up a second time.

### Telemetry

Two opt-in events with no details: `plan_started` and `plan_day_completed`. Both names are added to the worker's allow-list (`worker/src/events.ts`). The worker must be deployed before any build that sends them.

## Edge cases and failure modes

- **Days greater than chapters** (John has 21 chapters; 30 days asked): refused by the form as above. The chip "30" is not offered for John.
- **One-chapter books** (Obadiah, Philemon, 2 John, 3 John, Jude): only 1 day is possible.
- **Plan row arrives by sync without its day rows, or the reverse:** day rows whose plan is missing are ignored and not shown; they are not deleted, because the plan row may still be on its way.
- **A day row for a day number beyond the plan's length:** ignored.
- **A plan with an unknown `scheduleVersion` or a malformed scope** (written by a newer version): listed by name as "This plan needs a newer version of BibleMarker." with only "Delete plan" available.
- **Same day completed on two devices:** one row; the newer write wins, and either way the day is complete.
- **Day completed on one device, unmarked on another while offline:** newest change wins, as for any row.
- **Plan deleted on one device while another completes a day offline:** the plan stays deleted; the orphan day row is ignored and left in place.
- **Plan created on one device and deleted on another, seen by a device catching up:** the newest change wins, whichever device is read first, so the plan stays deleted.
- **A peer compacts while a device catches up:** journals are read before snapshots; if a listed journal vanishes, the catch-up fails and is retried later.
- **Catch-up keeps failing (offline, server error):** it is retried after 1, 2, 4 minutes and so on, never more often than once an hour once it reaches the cap, and the delay resets after a success or sign-out.
- **Plan deleted long ago, delete entry since compacted away:** it can come back from another device's snapshot during a catch-up; the reader can delete it again.
- **Plan deleted on one device while another uses "Shift my dates" offline, later:** newest wins, so the shifted plan row comes back on every device, with whatever day rows survive. This is accepted; the reader can delete it again.
- **Day rows that arrive before their plan row:** ignored until the plan row arrives, then shown.
- **Clock set back, or travel across time zones:** "behind" is recomputed from the local date each time the plan page renders; no data changes.
- **Start date in the future** (clock moved): the plan shows "Day 1 of {n}" and is not behind.
- **Midnight passes with the app open:** the next render uses the new date; no timer is required.
- **Saving fails:** the action shows the toast "Couldn't save your reading plan. Try again." and the screen stays as it was.
- **Reset ("clear database"):** both tables are emptied.
- **Backup made before this version:** restores with no plans.

## Constraints

- Stack and conventions as in `CLAUDE.md`: shared components, `scripture-*` colors, `@/` imports; new tables go through `src/lib/table-registry.ts`, `migrateSchema()` and `ensureTablesExist()`; all database access through `@/lib/database`.
- No new dependencies. No network use.
- Copy never says "missed", "streak", "failed" or "late". "Behind" appears only in "{k} days behind".
- The plan tables carry no study id and are untouched by the orphaned-study cleanup at startup.
- Mode checks go through `src/lib/appMode.ts`.
- Tests, in the PR that changes the behavior:
  - 4a: the schedule rule (every chapter exactly once, in order, at least one per day, the tie rule, whole Bible in 365 days sums to 1,189 chapters and 31,102 verses, a one-chapter book); `KJV_VERSE_COUNTS` has an entry per chapter for all 66 books; date helpers (due date, behind, shift) including a month boundary and a leap day; store create, complete, unmark, shift and delete with cascade; registry, migration, export, import and snapshot tests updated; a sync-level test for the older-version recovery.
  - 4b: component tests for the form's validation and chips, the list order, the behind line and "Shift my dates", plan detail check and uncheck, delete confirmation, and the newer-version card.
  - 4c: component tests for each end-of-chapter state, including two plans on one chapter.
  - `just check` passes on each PR.
- Each PR is checked in the iOS Simulator at phone portrait before it is handed over.

## Acceptance criteria

4a

1. `generateSchedule({ kind: 'book', bookId: 'John' }, 21)` returns 21 days of one chapter each, John 1 to John 21.
2. For every selection kind and every allowed number of days tested (1, 2, 7, 30 and the maximum), concatenating the days gives each chapter of the selection exactly once in canonical order, and no day is empty.
3. `generateSchedule({ kind: 'bible' }, 365)` covers 1,189 chapters and 31,102 verses.
4. In a sync-level test, two devices' change journals that each complete a different day of the same plan, applied to each other through `applyRemoteChange`, leave both day rows present on both.
5. A database exported with a plan and two completed days and imported into an empty database shows the same plan and days.
6. After "clear database", both tables are empty.
7. In a sync-engine test: a device that does not know the plan tables syncs past a peer's journal containing a plan and a completed day (its watermark moves beyond them); the same device, now knowing the tables, syncs once and has both rows. With the peer's journal compacted into a snapshot, the result is the same. A sync that fails midway leaves the tables unrecorded and a later sync recovers the rows.
8. `just check` exits 0.

4b

9. With no plans, the plan page shows "Start a reading plan" with three suggestions and "Choose my own".
10. Choosing "One book", "John", typing 30 shows "Choose between 1 and 21 days." and "Start plan" is disabled; typing 21 enables it; pressing it shows "Today's reading" with "John in 21 days · Day 1" and "John 1".
11. A plan whose stored start date is three days before today (set up as a fixture) with nothing complete shows "3 days behind" and "Shift my dates"; pressing it removes the line and completes nothing.
12. In plan detail, picking day 2, checking "Day 2 complete" and reopening the day shows it checked; unchecking removes it.
13. "Delete plan" then "Delete" removes the plan from the list; "Cancel" keeps it.
14. The mode switch offers Read, Plan and Study. With an active plan, Read and Study show nothing about it: not on the page, in the ⋯ menu or in Settings.

4c

15. With "John in 21 days" on day 1 and John 1 open in Plan, the end of the chapter shows "Mark day 1 complete"; pressing it returns to the plan page, headed "Done for today" with "Tomorrow" and "John 2".
16. With a plan whose day 1 is John 1–2 and John 1 open, the end of the chapter shows "Continue to John 2", which opens John 2.
17. With Genesis 1 open and only a John plan, no end action is shown.
18. `rg -i "missed|streak" src/components/ReadingPlans src/lib/readingPlans` prints nothing.
19. `just check` exits 0.

## Decisions

| Decision | Choice | Why | Decided by |
|---|---|---|---|
| Plan kinds in v1 | Generated only | Roadmap decision 6 | user (roadmap) |
| Several plans at once | Allowed | Roadmap decision 6 | user (roadmap) |
| Streaks and reminders | None | Roadmap decision 6 | user (roadmap) |
| Completing a day | Manual | Roadmap decision 6 | user (roadmap) |
| Sync | Plans and completed days sync; reading position does not | Roadmap decision 7 | user (roadmap) |
| One row per completed day with a computed id | Yes | Roadmap, Phase 4 | user (roadmap) |
| Falling behind | "{k} days behind" and "Shift my dates" | Roadmap: forgiving plans | user (roadmap) |
| Selections | Whole Bible, Old Testament, New Testament, one book | Covers "a book in 30 days" and "the Bible in 365" with little extra | agent default |
| Where plans live | Their own mode, Plan, between Read and Study | Plan information was always in the way in Read | user (2026-12-31) |
| Plan name | Generated, not editable | One less field; the name says what it is | agent default |
| Start date | Today only | Keeps the form to two questions | agent default |
| Schedule stored or computed | Computed, with a recorded rule version | Small rows; no thousand-row plans to sync | agent default |
| Balancing data | KJV verse counts | Already bundled; small differences between translations do not matter for balance | agent default |
| In-reader placement | Actions at the end of the chapter, in Plan only | Keeps the text clear | user (2026-12-31) |
| Telemetry | Two events, no details | The owner asked whether people use these features | agent default |
| Deleting a plan | Hard delete; a later change elsewhere can bring it back | Matches how every other row syncs; a soft-delete flag would not prevent it either | agent default |
| Orphaned day rows | Ignored and left in place | Tiny rows; deleting them could race with a plan row still arriving | agent default |
| Two plans on one chapter | Stacked actions | Rare; simplest honest display | agent default |
| Older-version recovery | Generic per-table catch-up, not a full watermark reset | A reset can bring back rows this device deleted | agent default |
| "Start reading" target | The day's first unread chapter | Chapters can be ticked one by one, as in YouVersion | user (2026-12-29) |

## Open questions

1. Should a plan be able to start on a date other than today? (Kevin)
2. Should "Whole Bible" offer further orders, such as Old and New Testament side by side? Chronological was added on 2026-12-31. (Kevin)
3. Wording: "Shift my dates", "{k} days behind", "Mark day {d} complete". (Kevin)
4. The telemetry worker must be deployed before a build that sends `plan_started` or `plan_day_completed`, or whole batches are rejected. Nothing in the build enforces that order; it is a release step. (Kevin)

## Existing code touched

| File | Change |
|---|---|
| New `src/lib/readingPlans/` (schedule, dates) | New |
| New `src/types/readingPlan.ts`, export in `src/types/index.ts` | New |
| `src/lib/table-registry.ts` | Extended: two tables |
| `src/lib/sqlite-db.ts` | Extended: schema 12, `ensureTablesExist`, export and import |
| `src/lib/database.ts` | Extended: wrappers, export and import, cascade delete |
| `src/lib/backup.ts`, `src/lib/validation.ts` | Extended: the two tables |
| `src/lib/sync-engine.ts` | Extended: one-time catch-up for synced tables this device has not yet caught up on |
| New `src/stores/readingPlanStore.ts`; `src/App.tsx` | New store; load at startup and after sync |
| `src/lib/appMode.ts`, `src/stores/appModeStore.ts`, new `src/stores/planPageStore.ts` | Extended: Plan mode and whether its page is showing |
| New `src/components/ReadingPlans/` | New: plan page, form, list, detail, end-of-chapter actions |
| `src/components/BibleReader/NavigationBar.tsx` | Extended: fewer controls on the plan page |
| `src/components/BibleReader/MultiTranslationView.tsx` | Extended: end-of-chapter actions |
| `src/lib/telemetry.ts`, `worker/src/events.ts`, `worker/README.md` | Extended: two events |
