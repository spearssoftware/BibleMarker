/**
 * Bible settings tab — translation language filter, default translation,
 * offline SWORD module downloads, and the ESV API key. Loads its own bible
 * preferences (API config, language filter, default translation), module
 * install statuses, and the available-translations list on mount, and owns the
 * `translationsUpdated` refresh listener.
 */

import { CheckIcon } from '@phosphor-icons/react';
import { useState, useEffect } from 'react';
import { confirmDialog } from '@/stores/confirmDialogStore';
import { updatePreferences, getPreferences } from '@/lib/database';
import { Input, DropdownSelect, Checkbox, Button } from '@/components/shared';
import {
  esvClient,
  saveApiConfig as saveApiConfigToDb,
  getAllTranslations,
  getAvailableModules,
  isModuleDownloaded,
  downloadModule,
  deleteModule,
  getModuleCopyright,
  isModuleBundled,
  hasModuleStrongs,
  LOCKMAN_URL,
  type ApiTranslation,
} from '@/lib/bible-api';

export function BibleSection() {
  // API Configuration state
  const [esvApiKey, setEsvApiKey] = useState('');
  const [savingApi, setSavingApi] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // SWORD module state
  const [moduleStatuses, setModuleStatuses] = useState<Record<string, 'installed' | 'downloading' | 'not-installed'>>({});
  const [downloadProgress, setDownloadProgress] = useState<Record<string, number>>({});

  // Language filter state
  const [selectedLanguageCodes, setSelectedLanguageCodes] = useState<string[]>([]);

  // Default translation state
  const [defaultTranslation, setDefaultTranslation] = useState<string>('kjv');
  const [availableTranslations, setAvailableTranslations] = useState<ApiTranslation[]>([]);
  const [savingDefaultTranslation, setSavingDefaultTranslation] = useState(false);

  useEffect(() => {
    async function loadBiblePrefs() {
      try {
        const prefs = await getPreferences();

        // Load API configs
        if (prefs.apiConfigs) {
          const esvConfig = prefs.apiConfigs.find(c => c.provider === 'esv');
          if (esvConfig?.apiKey) setEsvApiKey(esvConfig.apiKey);
        }

        // Load SWORD module statuses
        const modules = getAvailableModules();
        const statuses: Record<string, 'installed' | 'not-installed'> = {};
        for (const mod of modules) {
          statuses[mod.id] = (await isModuleDownloaded(mod.id)) ? 'installed' : 'not-installed';
        }
        setModuleStatuses(statuses);

        // Load language filter (default to English when unset)
        setSelectedLanguageCodes(
          prefs.translationLanguageFilter !== undefined
            ? prefs.translationLanguageFilter
            : ['en']
        );

        // Load default translation (fallback to NASB)
        setDefaultTranslation(prefs.defaultTranslation || 'sword-NASB');

        // Load available translations
        const translations = await getAllTranslations();
        setAvailableTranslations(translations);
      } catch (error) {
        console.error('Error loading bible preferences:', error);
      }
    }
    loadBiblePrefs();

    // Listen for translations updated event to refresh the list
    const handleTranslationsUpdated = async () => {
      try {
        const translations = await getAllTranslations();
        setAvailableTranslations(translations);
      } catch (error) {
        console.error('Error reloading translations:', error);
      }
    };

    window.addEventListener('translationsUpdated', handleTranslationsUpdated);
    return () => {
      window.removeEventListener('translationsUpdated', handleTranslationsUpdated);
    };
  }, []);

  async function saveEsvConfig(apiKey: string) {
    setSavingApi(true);
    setApiError(null);
    try {
      await saveApiConfigToDb({
        provider: 'esv',
        apiKey,
        enabled: apiKey.length > 0,
      });
      setEsvApiKey(apiKey);

      window.dispatchEvent(new Event('translationsUpdated'));

      const translations = await getAllTranslations();
      setAvailableTranslations(translations);
    } catch (err) {
      console.error('Failed to save API config:', err);
      setApiError(err instanceof Error ? err.message : 'Failed to save API config');
    } finally {
      setSavingApi(false);
    }
  }

  async function handleDownloadModule(moduleId: string) {
    setModuleStatuses(prev => ({ ...prev, [moduleId]: 'downloading' }));
    setDownloadProgress(prev => ({ ...prev, [moduleId]: 0 }));
    try {
      await downloadModule(moduleId, (percent) => {
        setDownloadProgress(prev => ({ ...prev, [moduleId]: percent }));
      });
      setModuleStatuses(prev => ({ ...prev, [moduleId]: 'installed' }));

      window.dispatchEvent(new Event('translationsUpdated'));
      const translations = await getAllTranslations();
      setAvailableTranslations(translations);
    } catch (err) {
      console.error(`Failed to download module ${moduleId}:`, err);
      setModuleStatuses(prev => ({ ...prev, [moduleId]: 'not-installed' }));
      setApiError(err instanceof Error ? err.message : 'Failed to download module');
    } finally {
      setDownloadProgress(prev => {
        const next = { ...prev };
        delete next[moduleId];
        return next;
      });
    }
  }

  async function handleDeleteModule(moduleId: string) {
    if (!(await confirmDialog({ title: 'Remove module', message: 'Remove this Bible module? You can re-download it later.', confirmLabel: 'Remove' }))) return;
    try {
      await deleteModule(moduleId);
      setModuleStatuses(prev => ({ ...prev, [moduleId]: 'not-installed' }));

      window.dispatchEvent(new Event('translationsUpdated'));
      const translations = await getAllTranslations();
      setAvailableTranslations(translations);
    } catch (err) {
      console.error(`Failed to delete module ${moduleId}:`, err);
      setApiError(err instanceof Error ? err.message : 'Failed to remove module');
    }
  }

  return (
    <div role="tabpanel" id="settings-tabpanel-bible" aria-labelledby="settings-tab-bible">
    <div className="space-y-0">
      {apiError && (
        <div className="bg-scripture-errorBg border border-scripture-error/30 rounded-lg p-3 text-scripture-errorText text-sm mb-4">
          {apiError}
        </div>
      )}

      {/* Show translations in (language filter) */}
      <div className="py-4">
        <div className="font-ui font-medium text-scripture-text mb-2">Show translations in</div>
        <p className="text-xs text-scripture-muted mb-3">
          Leave all unchecked to show every language. Check one or more to limit the translation list.
        </p>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {[
            { code: 'en', label: 'English' },
            { code: 'es', label: 'Spanish' },
            { code: 'fr', label: 'French' },
            { code: 'de', label: 'German' },
            { code: 'pt', label: 'Portuguese' },
            { code: 'it', label: 'Italian' },
            { code: 'nl', label: 'Dutch' },
            { code: 'ru', label: 'Russian' },
            { code: 'la', label: 'Latin' },
          ].map(({ code, label }) => (
            <Checkbox
              key={code}
              id={`lang-filter-${code}`}
              label={label}
              checked={selectedLanguageCodes.includes(code)}
              onChange={async () => {
                const next = selectedLanguageCodes.includes(code)
                  ? selectedLanguageCodes.filter((c) => c !== code)
                  : [...selectedLanguageCodes, code];
                setSelectedLanguageCodes(next);
                try {
                  await updatePreferences({
                    translationLanguageFilter: next.length > 0 ? next : undefined,
                  });
                  window.dispatchEvent(new Event('translationsUpdated'));
                  const translations = await getAllTranslations();
                  setAvailableTranslations(translations);
                } catch (error) {
                  console.error('Failed to save language filter:', error);
                  setSelectedLanguageCodes(selectedLanguageCodes);
                }
              }}
            />
          ))}
        </div>
      </div>

      <hr className="border-scripture-border/40" />

      {/* Default Translation Section */}
      <div className="py-4">
        <h3 className="text-base font-ui font-semibold text-scripture-text mb-4">Default Translation</h3>
        <p className="text-sm text-scripture-muted mb-4">
          Choose a default translation to use when the app starts. This will be automatically selected if no translation is currently active.
        </p>
        <DropdownSelect
          label="Default Translation"
          value={defaultTranslation}
          onChange={async (newValue) => {
            setDefaultTranslation(newValue);
            // Save immediately when changed
            setSavingDefaultTranslation(true);
            try {
              await updatePreferences({ defaultTranslation: newValue });
              // Reload translations to ensure the list is up to date
              const translations = await getAllTranslations();
              setAvailableTranslations(translations);
            } catch (error) {
              console.error('Failed to save default translation:', error);
            } finally {
              setSavingDefaultTranslation(false);
            }
          }}
          disabled={savingDefaultTranslation}
          options={[
            ...availableTranslations.map((translation) => ({
              value: translation.id,
              label: `${translation.name}${translation.abbreviation ? ` (${translation.abbreviation})` : ''}`
            }))
          ]}
        />
      </div>

      <hr className="border-scripture-border/40" />

      {/* Offline Bible Modules (SWORD) */}
      <div className="py-4">
        <h3 className="text-base font-ui font-semibold text-scripture-text mb-2">Offline Bible Modules</h3>
        <p className="text-sm text-scripture-muted mb-4">
          Download Bible translations for offline reading.
        </p>

        {/* Licensed modules (Lockman) */}
        <div className="mb-4">
          <h4 className="text-[13px] font-ui font-semibold text-scripture-muted mb-1">
            Licensed (The Lockman Foundation)
          </h4>
          <div className="divide-y divide-scripture-border/40">
            {getAvailableModules().filter(m => m.category === 'licensed' && (selectedLanguageCodes.length === 0 || selectedLanguageCodes.includes(m.language))).map(mod => {
              const status = moduleStatuses[mod.id] || 'not-installed';
              const progress = downloadProgress[mod.id];
              const copyright = getModuleCopyright(mod.id);
              return (
                <div key={mod.id} className="py-3">
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-scripture-text">{mod.abbreviation}</span>
                        {hasModuleStrongs(mod.id) && (
                          <span className="rounded-full bg-scripture-elevated px-2 py-0.5 text-xs text-scripture-muted">
                            Strong's
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-scripture-muted mt-0.5">{mod.name}</p>
                    </div>
                    <div className="flex-shrink-0 ml-2">
                      {status === 'installed' && isModuleBundled(mod.id) && (
                        <span className="text-xs text-scripture-muted">Included</span>
                      )}
                      {status === 'installed' && !isModuleBundled(mod.id) && (
                        <Button variant="ghost" size="sm" className="!text-scripture-errorText"
                          onClick={() => handleDeleteModule(mod.id)}
                        >
                          Remove
                        </Button>
                      )}
                      {status === 'downloading' && (
                        <span className="text-xs text-scripture-muted">
                          {progress !== undefined ? `${progress}%` : 'Downloading...'}
                        </span>
                      )}
                      {status === 'not-installed' && (
                        <Button size="sm"
                          onClick={() => handleDownloadModule(mod.id)}
                        >
                          Download
                        </Button>
                      )}
                    </div>
                  </div>
                  {copyright && (
                    <p className="text-xs text-scripture-muted mt-2 leading-tight">
                      {copyright.text}{' '}
                      <a
                        href={LOCKMAN_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-scripture-accent hover:underline"
                        onClick={(e) => {
                          e.preventDefault();
                          import('@/lib/platform').then(({ openUrl }) => openUrl(LOCKMAN_URL));
                        }}
                      >
                        lockman.org
                      </a>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Public domain modules */}
        <div>
          <h4 className="text-[13px] font-ui font-semibold text-scripture-muted mb-1">
            Public Domain
          </h4>
          <div className="divide-y divide-scripture-border/40">
            {getAvailableModules().filter(m => m.category === 'public-domain' && (selectedLanguageCodes.length === 0 || selectedLanguageCodes.includes(m.language))).map(mod => {
              const status = moduleStatuses[mod.id] || 'not-installed';
              const progress = downloadProgress[mod.id];
              return (
                <div key={mod.id} className="py-3">
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-scripture-text">{mod.abbreviation}</span>
                        {hasModuleStrongs(mod.id) && (
                          <span className="rounded-full bg-scripture-elevated px-2 py-0.5 text-xs text-scripture-muted">
                            Strong's
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-scripture-muted mt-0.5">{mod.name}</p>
                    </div>
                    <div className="flex-shrink-0 ml-2">
                      {status === 'installed' && isModuleBundled(mod.id) && (
                        <span className="text-xs text-scripture-muted">Included</span>
                      )}
                      {status === 'installed' && !isModuleBundled(mod.id) && (
                        <Button variant="ghost" size="sm" className="!text-scripture-errorText"
                          onClick={() => handleDeleteModule(mod.id)}
                        >
                          Remove
                        </Button>
                      )}
                      {status === 'downloading' && (
                        <span className="text-xs text-scripture-muted">
                          {progress !== undefined ? `${progress}%` : 'Downloading...'}
                        </span>
                      )}
                      {status === 'not-installed' && (
                        <Button size="sm"
                          onClick={() => handleDownloadModule(mod.id)}
                        >
                          Download
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <hr className="border-scripture-border/40" />

      {/* ESV API Section */}
      <div className="py-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-ui font-semibold text-scripture-text mb-3">ESV API</h3>
          {esvClient.isConfigured() ? (
            <span className="flex items-center gap-1 text-[13px] text-scripture-success">
              <CheckIcon size={16} aria-hidden />
              Key saved
            </span>
          ) : (
            <span className="text-[13px] text-scripture-muted">
              Needs a key
            </span>
          )}
        </div>
        <p className="text-sm text-scripture-muted mb-4">
          Get a free API key from ESV.org for English Standard Version text. Requires internet.
        </p>
        <div className="mb-4 space-y-2">
          <a
            href="https://api.esv.org/docs/"
            target="_blank"
            rel="noopener noreferrer"
            className="block px-3 py-2 text-sm font-ui bg-scripture-accent text-scripture-onAccent rounded-lg
                     hover:bg-scripture-accent/90 transition-all duration-200 shadow-md text-center"
          >
            View ESV API Documentation
          </a>
        </div>
        <div className="mb-4 py-3">
          <p className="text-xs text-scripture-text mb-1">
            <strong>How to get your API key:</strong>
          </p>
          <ol className="text-xs text-scripture-muted list-decimal list-inside space-y-1">
            <li>Click "View ESV API Documentation" above</li>
            <li>Follow the instructions to create an API Application</li>
            <li>You'll need to create an account if you don't have one</li>
            <li>Copy your API key and paste it below</li>
          </ol>
          <p className="text-xs text-scripture-muted mt-2 italic">
            Note: You'll need to create an API Application to get your key. The documentation will guide you through the process.
          </p>
        </div>
        <div className="flex gap-2">
          <div className="flex-1 min-w-0">
            <Input
              type="text"
              value={esvApiKey}
              onChange={(e) => setEsvApiKey(e.target.value)}
              placeholder={esvClient.isConfigured() ? "Edit your ESV API key" : "Paste your ESV API key here"}
            />
          </div>
          <Button
            onClick={() => saveEsvConfig(esvApiKey)}
            disabled={savingApi}
          >
            {savingApi ? 'Saving...' : esvClient.isConfigured() ? 'Update' : 'Save'}
          </Button>
        </div>
        {esvClient.isConfigured() && (
          <Button variant="ghost" size="sm" className="!text-scripture-errorText"
            onClick={async () => {
              if (await confirmDialog({ title: 'Remove API key', message: 'Are you sure you want to remove the ESV API key?', confirmLabel: 'Remove' })) {
                saveEsvConfig('');
                setEsvApiKey('');
              }
            }}
          >
            Remove API Key
          </Button>
        )}
      </div>
    </div>
    </div>
  );
}
