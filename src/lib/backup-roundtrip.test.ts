import { describe, it, expect, vi, beforeEach } from 'vitest'
import { validateBackup, getBackupPreview, restoreBackup, type BackupData } from './backup'
import { replaceAllData } from '@/lib/database'
import { performBackup } from '@/lib/autoBackup'
import { withSyncPaused } from '@/lib/sync-engine'
import {
  ISO, makeHighlightAnnotation, makeSymbolAnnotation, makeMarkingPreset,
  makeStudy, makeObservationList, makeObservationItem,
  makeTimeExpression, makePerson, makePlace,
  makeConclusion, makeInterpretation, makeApplication, makeVerseRef,
} from './__test__/factories'

// Mock database and autoBackup modules
vi.mock('@/lib/database')
vi.mock('@/lib/autoBackup', () => ({
  performBackup: vi.fn().mockResolvedValue(null),
}))

vi.mock('@/lib/sync-engine', () => ({
  withSyncPaused: vi.fn((work: () => Promise<unknown>) => work()),
}))

const mockReplaceAllData = vi.mocked(replaceAllData)
const mockPerformBackup = vi.mocked(performBackup)

const now = ISO

function makePreferences() {
  return {
    id: 'main',
    marking: {
      recentColors: ['red'],
      recentSymbols: ['cross'],
      defaultTool: 'highlight' as const,
      defaultColor: 'yellow' as const,
      defaultSymbol: 'cross' as const,
      toolbarPosition: 'bottom' as const,
      showToolbarByDefault: true,
    },
    fontSize: 'base' as const,
    theme: 'dark' as const,
    favoriteTranslations: ['sword-NASB'],
    recentTranslations: ['sword-NASB'],
  }
}

function makeSectionHeading(overrides?: Record<string, unknown>) {
  return {
    id: 'sh-1',
    title: 'The Beginning',
    beforeRef: makeVerseRef(),
    createdAt: new Date(now),
    updatedAt: new Date(now),
    ...overrides,
  }
}

function makeChapterTitle(overrides?: Record<string, unknown>) {
  return {
    id: 'ct-1',
    book: 'Genesis',
    chapter: 1,
    title: 'Creation',
    createdAt: new Date(now),
    updatedAt: new Date(now),
    ...overrides,
  }
}

function makeNote(overrides?: Record<string, unknown>) {
  return {
    id: 'note-1',
    moduleId: 'sword-NASB',
    content: 'A note about creation',
    ref: makeVerseRef(),
    createdAt: new Date(now),
    updatedAt: new Date(now),
    ...overrides,
  }
}

function makeMultiTranslationView(overrides?: Record<string, unknown>) {
  return {
    id: 'mtv-1',
    translationIds: ['sword-NASB', 'sword-KJV'],
    syncScrolling: true,
    ...overrides,
  }
}

/**
 * Build a fully populated BackupData as it would appear after JSON round-trip
 * (dates as ISO strings, not Date objects).
 */
function makeFullBackup(): BackupData {
  return JSON.parse(JSON.stringify({
    version: '0.12.5',
    timestamp: now,
    data: {
      preferences: makePreferences(),
      annotations: [
        makeHighlightAnnotation({ id: 'ann-1' }),
        makeSymbolAnnotation({ id: 'sym-1' }),
      ],
      sectionHeadings: [makeSectionHeading()],
      chapterTitles: [makeChapterTitle()],
      notes: [makeNote()],
      markingPresets: [makeMarkingPreset({ id: 'preset-1' })],
      studies: [makeStudy({ id: 'study-1', name: 'Genesis Study', isActive: true })],
      multiTranslationViews: [makeMultiTranslationView()],
      observationLists: [makeObservationList({
        id: 'ol-1',
        items: [makeObservationItem({ id: 'item-1' })],
      })],
      timeExpressions: [makeTimeExpression({ id: 'time-1' })],
      places: [makePlace({ id: 'place-1' })],
      people: [makePerson({ id: 'person-1' })],
      conclusions: [makeConclusion({ id: 'conclusion-1' })],
      interpretations: [makeInterpretation({ id: 'interp-1', meaning: 'God is creator' })],
      applications: [makeApplication({ id: 'app-1', teaching: 'God is sovereign' })],
      readingPlans: [{
        id: 'plan-1',
        scope: { kind: 'book', bookId: 'John' },
        days: 21,
        startDate: '2026-11-13',
        scheduleVersion: 1,
        createdAt: now,
        updatedAt: now,
      }],
      readingPlanDays: [1, 2].map((day) => ({
        id: `plan-1:${day}`,
        planId: 'plan-1',
        day,
        completedAt: now,
        updatedAt: now,
      })),
      readingPlanChapters: [
        { id: 'plan-1:John:3', planId: 'plan-1', bookId: 'John', chapter: 3, completedAt: now, updatedAt: now },
      ],
    },
  })) as BackupData
}

describe('backup roundtrip', () => {
  it('fully populated backup survives JSON serialize/deserialize and validates', () => {
    const backup = makeFullBackup()

    // Simulate writing to file and reading back
    const json = JSON.stringify(backup)
    const restored = JSON.parse(json) as BackupData

    const result = validateBackup(restored)
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('preview counts match after round-trip', () => {
    const backup = makeFullBackup()
    const roundTripped = JSON.parse(JSON.stringify(backup)) as BackupData

    const preview = getBackupPreview(roundTripped)
    expect(preview.annotations).toBe(2)
    expect(preview.sectionHeadings).toBe(1)
    expect(preview.chapterTitles).toBe(1)
    expect(preview.notes).toBe(1)
    expect(preview.markingPresets).toBe(1)
    expect(preview.studies).toBe(1)
    expect(preview.multiTranslationViews).toBe(1)
    expect(preview.observationLists).toBe(1)
    expect(preview.timeExpressions).toBe(1)
    expect(preview.places).toBe(1)
    expect(preview.people).toBe(1)
    expect(preview.conclusions).toBe(1)
    expect(preview.interpretations).toBe(1)
    expect(preview.applications).toBe(1)
  })

  it('data integrity preserved through round-trip', () => {
    const backup = makeFullBackup()
    const json = JSON.stringify(backup, null, 2)
    const restored = JSON.parse(json) as BackupData

    // Verify specific field values survived
    expect(restored.data.annotations[0].id).toBe('ann-1')
    expect(restored.data.annotations[0].type).toBe('highlight')
    expect(restored.data.annotations[1].type).toBe('symbol')
    expect(restored.data.sectionHeadings[0].title).toBe('The Beginning')
    expect(restored.data.chapterTitles[0].book).toBe('Genesis')
    expect(restored.data.notes[0].content).toBe('A note about creation')
    expect(restored.data.studies[0].name).toBe('Genesis Study')
    expect(restored.data.multiTranslationViews[0].translationIds).toEqual(['sword-NASB', 'sword-KJV'])
    expect(restored.data.observationLists[0].items).toHaveLength(1)
    expect(restored.data.places[0].name).toBe('Jerusalem')
    expect(restored.data.people[0].name).toBe('Moses')
    expect(restored.data.timeExpressions[0].expression).toBe('In the beginning')
    expect(restored.data.conclusions[0].term).toBe('therefore')
  })

  it('handles backup with cached chapters through round-trip', () => {
    const backup = makeFullBackup()
    backup.data.cachedChapters = [{
      id: 'cache-1',
      moduleId: 'sword-NASB',
      book: 'Genesis',
      chapter: 1,
      verses: { 1: 'In the beginning...', 2: 'The earth was...' },
      cachedAt: now,
    }]

    const restored = JSON.parse(JSON.stringify(backup)) as BackupData
    const result = validateBackup(restored)
    expect(result.valid).toBe(true)
    expect(restored.data.cachedChapters).toHaveLength(1)
    expect(restored.data.cachedChapters![0].verses).toEqual({ 1: 'In the beginning...', 2: 'The earth was...' })
  })
})

describe('restoreBackup', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockReplaceAllData.mockResolvedValue()
  })

  it('replaces all data', async () => {
    const backup = makeFullBackup()
    await restoreBackup(backup)

    expect(mockReplaceAllData).toHaveBeenCalledOnce()
  })

  it('creates a safety backup before replacing the data', async () => {
    const backup = makeFullBackup()
    const callOrder: string[] = []

    mockPerformBackup.mockImplementation(async () => {
      callOrder.push('backup')
      return null
    })
    mockReplaceAllData.mockImplementation(async () => {
      callOrder.push('replace')
    })

    await restoreBackup(backup)

    expect(callOrder).toEqual(['backup', 'replace'])
  })

  it('replaces the data only while sync is paused, passing on the backup as read', async () => {
    const backup = makeFullBackup()
    vi.mocked(withSyncPaused).mockImplementationOnce(async (work) => {
      expect(mockPerformBackup).not.toHaveBeenCalled()
      const result = await work()
      expect(mockReplaceAllData).toHaveBeenCalledOnce()
      return result
    })

    await restoreBackup(backup)

    expect(withSyncPaused).toHaveBeenCalledOnce()
    expect(mockReplaceAllData.mock.calls[0][1]).toBe(backup.data)
  })

  it('proceeds even if safety backup fails', async () => {
    const backup = makeFullBackup()
    mockPerformBackup.mockRejectedValue(new Error('backup failed'))

    await restoreBackup(backup)

    expect(mockReplaceAllData).toHaveBeenCalledOnce()
  })

  it('passes validated data to replaceAllData', async () => {
    const backup = makeFullBackup()
    await restoreBackup(backup)

    const importedData = mockReplaceAllData.mock.calls[0][0]
    expect(importedData.annotations).toHaveLength(2)
    expect(importedData.sectionHeadings).toHaveLength(1)
    expect(importedData.chapterTitles).toHaveLength(1)
    expect(importedData.notes).toHaveLength(1)
    expect(importedData.markingPresets).toHaveLength(1)
    expect(importedData.studies).toHaveLength(1)
    expect(importedData.multiTranslationViews).toHaveLength(1)
    expect(importedData.observationLists).toHaveLength(1)
    expect(importedData.timeExpressions).toHaveLength(1)
    expect(importedData.places).toHaveLength(1)
    expect(importedData.people).toHaveLength(1)
    expect(importedData.conclusions).toHaveLength(1)
    expect(importedData.interpretations).toHaveLength(1)
    expect(importedData.applications).toHaveLength(1)
    expect(importedData.readingPlans).toHaveLength(1)
    expect(importedData.readingPlanDays).toHaveLength(2)
    expect(importedData.readingPlanChapters).toHaveLength(1)
    expect(importedData.preferences).toEqual(backup.data.preferences)
  })

  it('restores a backup made before reading plans existed with no plans', async () => {
    const backup = makeFullBackup()
    delete backup.data.readingPlans
    delete backup.data.readingPlanDays
    delete backup.data.readingPlanChapters
    await restoreBackup(backup)

    const importedData = mockReplaceAllData.mock.calls[0][0]
    expect(importedData.readingPlans).toEqual([])
    expect(importedData.readingPlanDays).toEqual([])
    expect(importedData.readingPlanChapters).toEqual([])
  })

  it('skips invalid reading plan rows but keeps plans from a newer version', async () => {
    const backup = makeFullBackup()
    backup.data.readingPlans!.push(
      { ...backup.data.readingPlans![0], id: 'future', scope: { kind: 'topical' } as never, scheduleVersion: 2 },
      { ...backup.data.readingPlans![0], id: 'chronological', scope: { kind: 'chronological' }, days: 365 },
      { ...backup.data.readingPlans![0], id: 'bad', startDate: 'tomorrow' },
    )
    backup.data.readingPlanDays!.push({ ...backup.data.readingPlanDays![0], id: 'wrong-id' })
    backup.data.readingPlanChapters!.push({ ...backup.data.readingPlanChapters![0], id: 'wrong-id' })
    await restoreBackup(backup)

    const importedData = mockReplaceAllData.mock.calls[0][0]
    expect(importedData.readingPlans.map((p: { id: string }) => p.id)).toEqual(['plan-1', 'future', 'chronological'])
    expect(importedData.readingPlanDays).toHaveLength(2)
    expect(importedData.readingPlanChapters).toHaveLength(1)
  })

  it('throws when replaceAllData fails', async () => {
    const backup = makeFullBackup()
    mockReplaceAllData.mockRejectedValue(new Error('Import error'))

    await expect(restoreBackup(backup)).rejects.toThrow('Failed to restore backup')
  })

  it('restores backup with empty optional arrays', async () => {
    const backup = makeFullBackup()
    backup.data.timeExpressions = []
    backup.data.places = []
    backup.data.people = []
    backup.data.conclusions = []
    backup.data.interpretations = []
    backup.data.applications = []

    await restoreBackup(backup)

    const importedData = mockReplaceAllData.mock.calls[0][0]
    expect(importedData.places).toHaveLength(0)
    expect(importedData.applications).toHaveLength(0)
  })

  it('filters out invalid records instead of rejecting entire restore', async () => {
    const backup = makeFullBackup()
    // Add an invalid annotation alongside the valid ones
    backup.data.annotations.push({ id: '', type: 'invalid' } as never)

    await restoreBackup(backup)

    const importedData = mockReplaceAllData.mock.calls[0][0]
    // Invalid annotation should be filtered out, valid ones kept
    expect(importedData.annotations).toHaveLength(2)
  })

  it('validates conclusions, time expressions, entity notes, and keyword exclusions', async () => {
    const backup = makeFullBackup()
    backup.data.entityNotes = [
      {
        id: 'en-1', entityType: 'person', entitySlug: 'moses', entityName: 'Moses',
        content: 'Led Israel out of Egypt', createdAt: new Date(now), updatedAt: new Date(now),
      },
      { id: '', entityType: 'alien' } as never,
    ]
    backup.data.keywordExclusions = [
      {
        id: 'ke-1', presetId: 'preset-1', book: 'Genesis', chapter: 1, verse: 1,
        matchedText: 'god', createdAt: new Date(now), updatedAt: new Date(now),
      },
      { id: 'ke-2', presetId: '', book: 'Genesis', chapter: 0 } as never,
    ]
    backup.data.conclusions.push({ id: '', term: '' } as never)
    backup.data.timeExpressions.push({ id: 'time-bad', expression: '' } as never)

    await restoreBackup(backup)

    const importedData = mockReplaceAllData.mock.calls[0][0]
    // Invalid records dropped, valid ones kept — previously these four types
    // bypassed validation entirely on restore.
    expect(importedData.conclusions).toHaveLength(1)
    expect(importedData.timeExpressions).toHaveLength(1)
    expect(importedData.entityNotes).toEqual([expect.objectContaining({ id: 'en-1' })])
    expect(importedData.keywordExclusions).toEqual([expect.objectContaining({ id: 'ke-1' })])
  })

  it('rejects restore when all section headings are invalid', async () => {
    const backup = makeFullBackup()
    backup.data.sectionHeadings = [{ id: 'sh-1', title: '' } as never]

    await expect(restoreBackup(backup)).rejects.toThrow('No valid section headings found')
  })

  it('rejects restore when all chapter titles are invalid', async () => {
    const backup = makeFullBackup()
    backup.data.chapterTitles = [{ id: 'ct-1', book: '', chapter: 0 } as never]

    await expect(restoreBackup(backup)).rejects.toThrow('No valid chapter titles found')
  })
})

describe('backward compatibility', () => {
  it('validates backup missing optional observation arrays (pre-observation feature)', () => {
    const backup: Record<string, unknown> = {
      version: '0.5.0',
      timestamp: now,
      data: {
        preferences: { id: 'main' },
        annotations: [],
        sectionHeadings: [],
        chapterTitles: [],
        notes: [],
        markingPresets: [],
        studies: [],
        multiTranslationViews: [],
        observationLists: [],
        applications: [],
        // Missing: timeExpressions, places, people, conclusions, interpretations
      },
    }

    const result = validateBackup(backup)
    expect(result.valid).toBe(true)
  })

  it('validates backup with Date strings instead of Date objects', () => {
    const backup = makeFullBackup()
    // makeFullBackup already uses JSON round-trip so dates are strings
    expect(typeof backup.data.annotations[0].createdAt).toBe('string')

    const result = validateBackup(backup)
    expect(result.valid).toBe(true)
  })

  it('validates backup with extra unknown fields (forward compatibility)', () => {
    const backup = makeFullBackup() as unknown as Record<string, unknown>
    const data = backup.data as Record<string, unknown>
    data.futureFeature = [{ id: 'ff-1', data: 'something new' }]
    backup.newTopLevelField = 'future'

    const result = validateBackup(backup)
    expect(result.valid).toBe(true)
  })
})
