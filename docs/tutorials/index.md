# BibleMarker How-To Videos

Scripts for the BibleMarker tutorial series. One markdown file per video. Each script quotes
the **exact on-screen labels** users see — when the UI changes, update the matching script in
the same PR so scripts never drift from the app.

## Format

Every script uses the same shape:

- **Header** — Title, target length, and the one-sentence goal.
- **Flow table** — two columns: **On screen** (what to do / show) and **Voiceover** (what to say).
- **YouTube description** — a caption-friendly summary + step list for the video's description box.

Keep each video to **one task**. If a sub-feature needs its own two minutes, give it its own video.

## Tone & audience

The audience is **older, less tech-savvy Bible study users** — many come from paper, highlighters,
and colored pencils. Write and record accordingly:

- **Plain words.** No jargon. Don't say "inductive," "workflow," "scope," or "UI." If the app
  uses a word like "Scope," say the exact label but explain it in plain terms right after.
- **Say where things are.** "The row of buttons along the bottom of the screen," not "the nav bar."
  Point and move slowly; assume they're following along on their own device.
- **Reassure constantly.** "You can't break anything." "You can always change this later."
  "If you tap the wrong thing, just tap Cancel." Fear of breaking something is the #1 blocker.
- **One idea at a time.** Fewer steps, slower pace. It's fine for a "2-minute" video to run 2:30
  if it means the viewer keeps up.
- **Familiar analogies.** Colored pencils, highlighters, sticky notes, a notebook in the margin.
- **No rushing the taps.** On screen, pause on each button after tapping so viewers can find it.

## Series

Recommended viewing order. Status: `scripted` → `recorded` → `published`.

| #  | Video | File | Length | Status | YouTube |
|----|-------|------|--------|--------|---------|
| 01 | Getting Started | [01-getting-started.md](01-getting-started.md) | ~2min | scripted | — |
| 02 | Accounts & Sync | [02-accounts-sync.md](02-accounts-sync.md) | ~2min | planned | — |
| 03 | Create a Study | [03-create-a-study.md](03-create-a-study.md) | ~90s | planned | — |
| 04 | Marking Keywords | [04-marking-keywords.md](04-marking-keywords.md) | ~2min | scripted | — |
| 05 | People, Places & Time | [05-people-places-time.md](05-people-places-time.md) | ~2min | planned | — |
| 06 | Lists & Flow | [06-lists-and-flow.md](06-lists-and-flow.md) | ~2min | planned | — |
| 07 | The Analyze Tab | [07-analyze-tab.md](07-analyze-tab.md) | ~2min | planned | — |
| 08 | The Study Tools Tab | [08-reference-tab.md](08-reference-tab.md) | ~90s | planned | — |
| 09 | Export & Share (PDF) | [09-export-and-share.md](09-export-and-share.md) | ~90s | planned | — |
| 10 | Settings & Backups | [10-settings-and-backups.md](10-settings-and-backups.md) | ~2min | planned | — |

## Navigation reference (for scripting)

The app has three modes, chosen from the top bar: **Read**, **Plan** and **Study**.

**Read** has no bottom toolbar. A handle at the edge of the page opens **Discover** (bottom edge on
phones and upright tablets, right edge on wide screens). Selecting a word shows the simple marking sheet.

**Plan** opens on the reading plan's own page: today's chapters, **Start reading**, **My plans** and **New plan**.
Once a reading is started it looks like Read, with **Mark day … complete** at the end of the day's last chapter.

**Study** has a bottom toolbar with five tabs — use these exact names in scripts:

- **Discover** (🧭) — the chapter's setting, Who's here, cross-references, commentary, Look closer
- **Key Words** (✏️) — keywords: create, scope, matches, apply, appearance
- **Observe** (🔍) — Lists · People · Places · Time · Flow
- **Analyze** (📊) — Chapter · Overview · Timeline · Places · Themes · Interpret · Apply
- **Study Tools** (📖) — Chapter · Search · Strong's · Hebrew/Greek · Cross-Refs

The **⋯** menu at the top right holds **Export page…**, **Text options** (an **Aa**
button in the top bar on wide screens) and **Settings** — Appearance · Bible · Backup & Sync · Studies
(Study only) · Help. On the plan page it holds only **Settings**.

**Export page…** opens the "Save as PDF" popover.

> Note: there is **no Contrasts tracker** and the **Study Tools tab is research tools**, not the
> Bible reader. Don't script either as if they were something else.
