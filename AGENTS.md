# BibleMarker — Project Rules

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS 4, Vite 8
- **State**: Zustand (stores in `src/stores/`)
- **Database**: SQLite via `@tauri-apps/plugin-sql` (native only — no web/PWA)
- **Desktop/Mobile**: Tauri 2 (Rust in `src-tauri/`)
- **Sync**: Journal-based sync to the Cloudflare Worker over HTTP, keyed to a signed-in account (`worker/`). (Legacy iCloud file sync was removed in 3.1.0.)
- **Build**: pnpm, Vitest, ESLint

## Folder Structure

```
src/
├── components/     # Feature-based folders (BibleReader/, Observation/, etc.)
│   └── shared/     # Reusable UI: Button, Modal, Input, Form, Overlay, etc.
├── hooks/          # Custom React hooks
├── lib/            # Core utilities — bible-api/, database.ts, sqlite-db.ts, sync.ts
├── stores/         # Zustand stores (useXxxStore naming)
└── types/          # TypeScript definitions (barrel: src/types/index.ts)
```

## Key Conventions

- **Imports**: Use `@/` path alias (maps to `src/`)
- **Components**: Named exports, feature-based folders, barrel `index.ts` per folder
- **Stores**: `useXxxStore` naming, `persist` middleware for UI state
- **Styling**: Tailwind utilities + `scripture-*` CSS variables (see below)
- **Database**: Always import from `@/lib/database` — never `sqlite-db.ts` directly

## Styling — scripture-* Variables

All colors must use `scripture-*` theme variables. Never use raw Tailwind color utilities (`bg-green-500`, `text-red-600`, etc.).

```tsx
// ✅
<div className="bg-scripture-surface text-scripture-text border-scripture-border">
<span className="text-scripture-error">Error</span>

// ❌
<div className="bg-white text-gray-900">
<span className="text-red-500">Error</span>
```

Key variables: `scripture-bg`, `scripture-surface`, `scripture-elevated`, `scripture-text`, `scripture-muted`, `scripture-accent`, `scripture-border`, `scripture-error`, `scripture-success`, `scripture-warning`, `scripture-info`

## Shared Components — Always Use Them

Never write raw `<button>`, `<input>`, `<textarea>`, or `<select>` elements with inline Tailwind classes when a shared component exists.

```tsx
import { Button, Modal, Input, Textarea, Select, Checkbox, Label } from '@/components/shared';
```

### Buttons

| Variant | Use For |
|---------|---------|
| `primary` | Main actions (Save, Create, Confirm) |
| `secondary` | Alternative actions (Cancel, Back) |
| `destructive` | Dangerous actions (Delete, Remove) |
| `ghost` | Subtle actions, toolbars |

Sizes: `sm`, `md` (default), `lg`. Props: `variant`, `size`, `fullWidth`, `disabled`, standard HTML button attrs.

**Exceptions** where raw `<button>` is acceptable:
- Icon-only toolbar buttons
- Toggle/chip buttons with selected state
- Buttons inside HTML template strings

```tsx
// Icon-only — raw button is fine
<button onClick={onClose} className="p-1 text-scripture-muted hover:text-scripture-text" aria-label="Close">✕</button>
```

### Forms

All form components support `label`, `error`, `helpText`, and standard HTML attrs. Use `FORM_GROUP_SPACING` / `FORM_FIELD_SPACING` constants for consistent layout.

If you need a custom input style, import and extend `BASE_INPUT_CLASSES` from `@/components/shared/Form`.

## Zustand Stores

```typescript
import { getAllXxx, saveXxx, deleteXxx } from '@/lib/database';

export const useXxxStore = create<XxxState>()(
  persist(
    (set, get) => ({
      items: [],
      activeId: null,

      loadItems: async () => {
        const items = await getAllXxx();
        set({ items });
      },

      createItem: async (data) => {
        const item = { id: crypto.randomUUID(), ...data, createdAt: new Date(), updatedAt: new Date() };
        await saveXxx(item);
        set({ items: [...get().items, item] });
        return item;
      },
    }),
    {
      name: 'xxx-state',
      partialize: (state) => ({ activeId: state.activeId }), // persist IDs/prefs only, not full data
    }
  )
);
```

Conventions:
- **No data store persists full arrays.** Observation/worksheet stores use `partialize: (_state) => ({})` and reload from DB on mount. UI/preference stores may persist IDs and preferences.
- Every consumer of such a store must call the store's `load*` function on mount. A component showing empty content is usually a missing `load*` call.
- All DB operations are async
- Optimistic pattern: write to DB, then update local state

## Database Architecture

- `src/lib/sqlite-db.ts` — raw SQLite driver (never import directly)
- `src/lib/database.ts` — all CRUD, cache ops, raw SQL; **always import from here**
- `src/lib/sync-engine.ts` — journal-based sync engine (writes JSON journals through a storage backend)
- `src/lib/storage-backend.ts` — `HttpStorageBackend`, the sole backend, talks to the Cloudflare Worker
- `src/lib/sync.ts` — public sync API and status management

The database lives in the app data directory (`sqlite:biblemarker.db`) and is never synced as a file. Sync works by writing JSON journal files through the storage backend to the Cloudflare Worker (`worker/`), scoped to the signed-in account.

All write operations via `database.ts` automatically log to `change_log` for sync.

### Schema Migrations

Update `SCHEMA_VERSION` and `migrateSchema()` in `sqlite-db.ts`:

```typescript
const SCHEMA_VERSION = 5; // bump for each migration

async function migrateSchema(db, fromVersion, toVersion) {
  if (fromVersion < 3) { /* add tables/columns */ }
}
```

When adding a new table, you MUST also:
- Add it to `VALID_TABLE_NAMES` in `sqlite-db.ts` — generic CRUD throws "Invalid table name" otherwise.
- Add it to `SYNCED_TABLES` if it should sync between devices.
- Add it to `ensureTablesExist()` in `sqlite-db.ts` — safety net for tables missed during migration (e.g., schema version bumped but table creation skipped under hot-reload).

## Bible API

All Bible API logic is in `src/lib/bible-api/`. Two providers:

| Provider | Module | Key Required | Notes |
|----------|--------|-------------|-------|
| SWORD | `sword.ts` + `sword-ztext.ts` | No | Local zText modules, offline. NASB bundled with app. |
| ESV | `esv.ts` | Yes | Network API, requires API key from esv.org |

SWORD modules are downloaded on demand and stored in `{appDataDir}/sword/`. NASB 2020 and NASB 1995 are bundled as app resources (`src-tauri/resources/`). Module registry is hardcoded in `sword.ts`.

Key functions: `fetchChapter()`, `getAllTranslations()`, `downloadModule()`, `isModuleDownloaded()`.

Error handling: use `BibleApiError`, check `isNetworkError()` / `isOnline()`, use `retryWithBackoff()`.

## Running the App

The `justfile` wraps the commands below — run `just` to list recipes. `just check` runs the full CI gate (lint, typecheck, tests, web build, Rust fmt + clippy).

```bash
pnpm run tauri:dev        # Desktop dev (sets CARGO_HOME, unsets CI)
pnpm run tauri:build      # Desktop production build
pnpm run ios:dev          # iOS simulator
pnpm run ios:build        # iOS production
```

**Never** run bare `pnpm tauri dev` — always use `pnpm run tauri:dev` (uses `scripts/tauri.sh`).

For a specific target: `CARGO_HOME="$(pwd)/.cargo-home" unset CI && pnpm tauri build --target aarch64-apple-darwin`

## CI / GitHub Actions

| Workflow | Trigger | Jobs |
|----------|---------|------|
| `ci` | push/PR to main (non-docs) | `pnpm run lint`, `pnpm test`, Rust format/checks |
| `ci-docs-skip` | PR to main (docs-only) | stub jobs that satisfy branch protection without building |
| `security` | push/PR to main | semgrep static analysis + CodeQL |
| `cla` | PR opened/updated, PR comment | requires the PR opener and any other human commit author to sign `CLA.md` (`scripts/cla-check.js`) |
| `dependency-review` | PR to main | flags vulnerable dependency changes |
| `release` | tag `app-v*` / manual | Tauri builds (macOS, Linux, Windows, iOS, Android) + draft release |
| `release-tag` | release PR merged | creates the `app-vX.Y.Z` tag that triggers `release` |
| `promote-release` | manual | flips a prerelease to the stable/latest release |
| `testflight` | manual | iOS build + TestFlight upload (writes "What to Test" notes) |
| `testflight-notes` | manual | rewrites a build's "What to Test" notes without rebuilding |
| `store-submit` | manual (`just store-push`) | submits a release to App Store review and promotes it to Google Play production |
| `build-ci-images` | weekly / manual | rebuilds the CI container images |
| `regenerate-flatpak-sources` | manual | regenerates vendored Flatpak sources (parked) |

Local reproduction:

```bash
pnpm run lint
pnpm test
unset CI && pnpm tauri build   # always unset CI for local Tauri builds
```

macOS release builds require Apple signing certs (CI secrets only). `public/icon.svg` must exist for icon generation during release.

## Release Workflow

- **Tag format**: `app-vX.Y.Z` (semver)
- **Release notes**: auto-generated from commits since the last tag (`--generate-notes`)

### User-Facing Release Notes

Every release carries a `## What's New` section **before** the auto-generated commit list. This section is fetched by the app and shown to users as an in-app popup on first launch after an update.

Pass `--notes` to `pnpm run release` and it is handled for you: the script commits the text to `.github/release-notes/vX.Y.Z.md` on the release branch, and the publish workflow's "Prepend What's New" step puts it at the top of the release body once the merge creates the tag. To reword it after cutting the release PR but before merging, edit that file on the release branch. To add a section to a release that was cut without `--notes`, edit the release body on GitHub by hand.

Rules for `## What's New`:
- Write for non-technical Bible study users — no jargon, no internal terms
- Use plain bullet points describing what the user can now do or what got fixed for them
- **Omit the section entirely** for patch releases that are purely internal fixes (no visible user impact)
- Keep it short — 2–5 bullets max

Example:
```markdown
## What's New
- Choose from 4 scripture fonts in Appearance settings
- Studies are now easier to find — go to Settings → Studies to create one
- Fixed an issue where deleted keywords still appeared in the Places list
```

```bash
pnpm run release -- patch                                   # 1.6.3 → 1.6.4
pnpm run release -- minor                                   # → next minor
pnpm run release -- major                                   # → next major
pnpm run release -- patch --notes "- Bullet one\n- Bullet two"   # prepend What's New automatically
```

Prefer `--notes` over editing the draft on GitHub after the fact. Pitfalls:
- `--notes` requires a string argument immediately after it. An empty value silently fails under `set -euo pipefail`.
- `\n` in the `--notes` string becomes a real newline, so one bullet per `\n`.
- The script aborts on uncommitted changes — commit `Cargo.lock` and `project.yml` from dev builds first.
- From a prerelease (e.g. `1.7.0-beta.4`): `patch` finalizes at the same base (`1.7.0`) — npm semantics — while `minor`/`major` still increment from the base (`1.8.0` / `2.0.0`).
- Every release publishes a single `latest.json` manifest consumed by the Tauri updater.

The script creates a `release/vX.Y.Z` branch with the version bump, pushes it, and opens a PR. When the PR is merged, the `release-tag` workflow automatically creates the `app-vX.Y.Z` tag, which triggers the publish workflow and creates a draft GitHub Release.

### Submitting to the stores

Store submission is never automatic. Once a release is tagged and its builds are in TestFlight and the Play `internal` track:

```bash
just store-check 3.2.9          # dry run: every check, no changes
just store-push 3.2.9           # App Store review + Play production (both)
just store-push 3.2.9 android   # one store only, e.g. to retry after a failure
```

Or `/push-to-production 3.2.9` in Claude Code. iOS is set to release automatically once approved; Android goes to 100% immediately.

The store "What's New" comes from `.github/release-notes/vX.Y.Z.md` on `main`, so the run fails without one. Keep it concise and limited to what users need to know changed; Google Play caps it at 500 characters. Releases cut without `--notes` need the file added on `main` before pushing.

### Prerelease gate (desktop)

The publish workflow publishes every release as a **prerelease** (`gh release edit --draft=false --prerelease` in the `publish-release` job). GitHub's `/releases/latest` excludes prereleases, and that endpoint backs all three desktop update paths — the Tauri updater's `releases/latest/download/latest.json`, the in-app "update available" nudge, and the What's New popup (`src/lib/updateCheck.ts`). So a fresh release does **not** auto-ship to desktop/stable users; they stay on the last **promoted** release. iOS/TestFlight is a separate pipeline and is unaffected — you can cut a release to test on TestFlight without pushing desktop.

**Promote to stable** when ready (makes it the target for desktop auto-update + What's New):
- Run the `promote-release` workflow (Actions tab → promote-release → Run workflow) with the version (e.g. `3.1.3`), or
- `gh release edit app-vX.Y.Z --prerelease=false --latest --repo spearssoftware/BibleMarker`, or
- untick "Set as a pre-release" and tick "Set as the latest release" on the GitHub Release.

Add the `## What's New` section to the release you promote (not necessarily the first prerelease) so the in-app popup shows it once it's live.

Retagging (e.g. to add a hotfix):
```bash
gh release delete app-vX.Y.Z --yes
git push origin :refs/tags/app-vX.Y.Z
```
Then re-merge or manually create the tag on the desired commit.

After merging a release PR, monitor at:
- https://github.com/spearssoftware/BibleMarker/actions
- https://github.com/spearssoftware/BibleMarker/releases
