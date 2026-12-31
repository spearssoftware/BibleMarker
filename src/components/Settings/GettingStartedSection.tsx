/**
 * Getting Started Section Component
 *
 * Provides an overview of key features and how to use them. Study-only
 * features are shown only in Study mode.
 */

import { MODE_LABELS, modeDescription, useIsStudyMode } from '@/lib/appMode';
import { useDiscoveryEnabled } from '@/lib/discovery-config';
import { APP_MODES } from '@/stores/appModeStore';

export function GettingStartedSection() {
  const discoveryEnabled = useDiscoveryEnabled();
  const isStudy = useIsStudyMode();

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-ui font-semibold text-scripture-text mb-4">Getting Started</h3>
        <div className="space-y-4 text-xs text-scripture-text">
          <div>
            <div className="font-medium text-scripture-text mb-2">Modes</div>
            <ul className="space-y-1.5 text-scripture-muted ml-4 list-disc">
              {APP_MODES.map(m => (
                <li key={m}>
                  <strong className="text-scripture-text">{MODE_LABELS[m]}.</strong> {modeDescription(m, discoveryEnabled)}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="font-medium text-scripture-text mb-2">📖 Reading the Bible</div>
            <ul className="space-y-1.5 text-scripture-muted ml-4 list-disc">
              <li>Select a translation from the navigation bar</li>
              <li>Choose a book and chapter to read</li>
              <li>View up to 3 translations side-by-side</li>
              <li>Use arrow keys or J/K to navigate between chapters</li>
              <li>Click verse numbers to add inline notes (supports Markdown)</li>
              <li>The same menu opens the verse&rsquo;s cross-references and its Hebrew or Greek</li>
              <li>Change the text size, font and theme from Text options (Aa) in the top bar or the ⋯ menu</li>
              {!isStudy && <li>The top bar slides away as you scroll down. Scroll up to bring it back</li>}
            </ul>
          </div>

          {discoveryEnabled && (
            <div>
              <div className="font-medium text-scripture-text mb-2">🧭 Discover</div>
              <ul className="space-y-1.5 text-scripture-muted ml-4 list-disc">
                <li>{isStudy ? 'Open Discover from the toolbar' : 'Tap or pull the handle at the edge of the page to open Discover, and tap it again to close it'}</li>
                <li>See where and when the chapter happens, who is in it, and which other passages connect to it</li>
                <li>Read Matthew Henry&rsquo;s commentary beside the text</li>
              </ul>
            </div>
          )}

          <div>
            <div className="font-medium text-scripture-text mb-2">📅 Reading plans</div>
            <ul className="space-y-1.5 text-scripture-muted ml-4 list-disc">
              <li>Choose Plan at the top of the page to start one, and to find each day&rsquo;s chapters</li>
              <li>Read the whole Bible, a testament or one book in the number of days you choose</li>
              <li>Behind? Shift my dates moves the plan so today&rsquo;s reading is the next one you haven&rsquo;t finished</li>
            </ul>
          </div>

          {!isStudy && (
            <div>
              <div className="font-medium text-scripture-text mb-2">✏️ Marking</div>
              <p className="text-scripture-muted">
                Select a word or phrase to highlight, underline or color it. Choose &quot;every one in this chapter&quot; to mark each place it appears.
              </p>
              <p className="text-scripture-muted mt-2">Key words you set up in Study show only in Study.</p>
            </div>
          )}

          {isStudy && (
            <>
              <div>
                <div className="font-medium text-scripture-text mb-2">✏️ Key Words: Keyword vs Match vs Apply</div>
                <p className="text-scripture-muted mb-2">
                  Three different actions, often confused. Here&rsquo;s how they differ:
                </p>
                <div className="space-y-3 text-scripture-muted">
                  <div>
                    <div className="font-medium text-scripture-text">🔑 Keyword</div>
                    <p>A word or concept you track. Gets a color and symbol, auto-highlights every match in every translation.</p>
                    <p className="italic text-[11px] mt-0.5">Example: create a keyword <strong>&ldquo;God&rdquo;</strong> → every &ldquo;God&rdquo; lights up automatically wherever it appears.</p>
                  </div>
                  <div>
                    <div className="font-medium text-scripture-text">➕ Add as a Match</div>
                    <p>Expands an existing keyword so it also auto-matches another word.</p>
                    <p className="italic text-[11px] mt-0.5">Example: add <strong>&ldquo;LORD&rdquo;</strong> as a match for &ldquo;God&rdquo; → from then on, both &ldquo;God&rdquo; and &ldquo;LORD&rdquo; highlight everywhere.</p>
                  </div>
                  <div>
                    <div className="font-medium text-scripture-text">🎯 Apply</div>
                    <p>Marks <em>just this one occurrence</em> with a keyword&rsquo;s color/symbol. Does <strong>not</strong> change what the keyword matches anywhere else.</p>
                    <p className="italic text-[11px] mt-0.5">Example: in &ldquo;And <strong>He</strong> spoke…&rdquo; the &ldquo;He&rdquo; refers to Jesus. Apply the Jesus keyword just to this &ldquo;He&rdquo;. Not every &ldquo;He&rdquo; in the Bible refers to Jesus, so you don&rsquo;t want it as a match.</p>
                  </div>
                </div>
                <p className="text-scripture-muted mt-3">
                  Open Key Words from the toolbar (✏️ or press 1), or pick one from the selection menu after selecting text. Create a study to scope keywords to a specific book or topic.
                </p>
              </div>

              <div>
                <div className="font-medium text-scripture-text mb-2">🔍 Observe</div>
                <ul className="space-y-1.5 text-scripture-muted ml-4 list-disc">
                  <li>Open Observe (🔍 or press 2) to capture structured study observations</li>
                  <li>📝 Lists: free-form observation lists per chapter, plus people, places, and time entries</li>
                  <li>💡 Conclusions: record what you learn from the chapter</li>
                </ul>
              </div>

              <div>
                <div className="font-medium text-scripture-text mb-2">📊 Analyze</div>
                <ul className="space-y-1.5 text-scripture-muted ml-4 list-disc">
                  <li>Open Analyze (📊 or press 3) for deeper study tools</li>
                  <li>📄 Chapter: at-a-glance summary and structure</li>
                  <li>📚 Overview: book-level themes and outlines</li>
                  <li>📅 Timeline, 🗺️ Places, 🔍 Themes: contextual research</li>
                  <li>💭 Interpret and ✍️ Apply: personal study notes</li>
                </ul>
              </div>

            </>
          )}

          <div>
            <div className="font-medium text-scripture-text mb-2">📖 Study Tools</div>
            <ul className="space-y-1.5 text-scripture-muted ml-4 list-disc">
              <li>Open Study Tools ({isStudy ? '📖 from the toolbar' : discoveryEnabled ? '📖 from links in Discover or a verse number' : '📖 from a verse number'}) to look up information for what you&rsquo;re reading</li>
              <li>📖 Chapter: every person, place, topic, and event tied to the current chapter</li>
              <li>🔎 Search: find any person, place, or topic across the reference data</li>
              <li>🔤 Strong&rsquo;s: Hebrew and Greek lexicon entries (also accessible from the selection menu)</li>
              <li>א Hebrew/Greek: original-language word breakdown for the current verse</li>
              <li>🔗 Cross-Refs: cross-references for the current verse</li>
            </ul>
          </div>

          <div>
            <div className="font-medium text-scripture-text mb-2">🔎 Search</div>
            <ul className="space-y-1.5 text-scripture-muted ml-4 list-disc">
              <li>Press Cmd/Ctrl+F or tap the search icon in the navigation bar</li>
              <li>Search Bible text, notes, and annotations</li>
              <li>Search by verse reference (e.g., &ldquo;John 3:16&rdquo;)</li>
            </ul>
          </div>

          <div>
            <div className="font-medium text-scripture-text mb-2">💾 Backup & Export</div>
            <ul className="space-y-1.5 text-scripture-muted ml-4 list-disc">
              <li>Export data backup (JSON) from Settings → Backup & Sync for data recovery</li>
              <li>Export study notes (Markdown) for a readable, formatted document</li>
              <li>Save backups to cloud folders (iCloud Drive, Google Drive) for automatic syncing</li>
              <li>Restore from backups to recover your study work</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
