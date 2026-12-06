import fs from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mock2026SepG2Passages } from '../src/content/mock2026SepG2.ts'
import { textbookNeungyul2Passages } from '../src/content/textbookNeungyul2.ts'
import {
  makeVocabTransformKey,
  parseVocabTransformKey,
  TITLE_STYLES,
  TRANSFORM_KINDS,
  TRAP_TYPES,
  type GeneratedBanks,
  type LevelTestQuestion,
  type TitleQuestion,
  type TitleStyle,
  type TransformKind,
  type TrapType,
  type VocabTransformEntry,
  type VocabTransformMap,
} from '../src/content/generated/types.ts'
import type { FocusUnit, Passage, PassageSentence } from '../src/types.ts'

export type RuleId =
  | 'RULE-1'
  | 'RULE-2'
  | 'RULE-3'
  | 'RULE-4'
  | 'RULE-5'
  | 'RULE-6'
  | 'RULE-7'
  | 'RULE-8'
  | 'RULE-9'

export interface QaError {
  rule: RuleId
  file: string
  key: string
  message: string
}

export interface ValidationResult {
  ok: boolean
  mode: 'phase0' | 'full'
  errors: QaError[]
  stats: Record<string, number>
}

export interface PracticeSectionLite {
  sectionId: string
  passageId: string
  label: string
  subheading?: string
  startIndex: number
  sentences: PassageSentence[]
}

const MOCK_FILE = 'src/content/mock2026SepG2.ts'
const TEXTBOOK_FILE = 'src/content/textbookNeungyul2.ts'
const GENERATED_INDEX_REL = 'src/content/generated/index.ts'

const WORD_PRONOUNCED_ACRONYMS = new Set([
  'NASA',
  'NATO',
  'FIFA',
  'STEM',
  'SCUBA',
  'LASER',
  'RADAR',
  'RAM',
  'ROM',
  'SIM',
  'PIN',
  'SWAT',
  'MODEM',
  'SONAR',
  'ASCII',
  'OPEC',
  'AIDS',
  'GIF',
  'JSON',
])

const LOWERCASE_CAPITALIZED_WHITELIST = new Set([
  'English',
  'European',
  'American',
  'Korean',
  'Asian',
  'African',
  'French',
  'German',
  'Spanish',
  'Chinese',
  'Japanese',
  'Latin',
  'Greek',
  'Roman',
  'Internet',
  'Earth',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
])

const VALID_TRAP_TYPES = new Set<string>(TRAP_TYPES)
const VALID_TITLE_STYLES = new Set<string>(TITLE_STYLES)
const HANGUL_RE = /[가-힣]/
const MAX_SKEW_REUSE = 4

let hookInstalled = false

/**
 * Registers a Node 22 `registerHooks` resolver so extensionless relative TS imports
 * inside `src/content/generated/index.ts` resolve cleanly under `--experimental-strip-types`.
 */
export function ensureTsExtensionHook(): void {
  if (hookInstalled || typeof registerHooks !== 'function') return
  hookInstalled = true
  registerHooks({
    resolve(specifier, context, nextResolve) {
      try {
        return nextResolve(specifier, context)
      } catch (err) {
        if (
          (specifier.startsWith('./') || specifier.startsWith('../')) &&
          context.parentURL?.startsWith('file:')
        ) {
          const baseDir = path.dirname(fileURLToPath(context.parentURL))
          for (const ext of ['.ts', '.mts', '.tsx', '/index.ts']) {
            const candidate = path.resolve(baseDir, specifier + ext)
            if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
              return nextResolve(pathToFileURL(candidate).href, context)
            }
          }
        }
        throw err
      }
    },
  })
}

export function formatQaError(err: QaError): string {
  return `[${err.rule}] ${err.file} ${err.key}: ${err.message}`
}

export function normalizeText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function startsWithVowelSound(raw: string): boolean {
  const cleaned = raw.trim().replace(/^["'“‘(\[]+/, '')
  const firstToken = cleaned.split(/[\s\-/]+/)[0] ?? ''
  const token = firstToken.replace(/[^a-zA-Z0-9']/g, '')
  if (!token) return false

  // Numeric / ordinal tokens: 8, 8th, 11, 11th, 18, 18th, 80..89, 800...
  const numMatch = token.match(/^(\d+)(?:st|nd|rd|th)?$/i)
  if (numMatch) {
    const digits = numMatch[1]
    return digits === '11' || digits === '18' || digits.startsWith('8')
  }

  // All-caps initialisms (MBA, FBI, HTML, NGO, EU, AI vs URL, USB, CEO, UN, US, UK, UNESCO, UNICEF)
  if (/^[A-Z]{2,}$/.test(token) && !WORD_PRONOUNCED_ACRONYMS.has(token)) {
    return /^[AEFHILMNORSX]/.test(token)
  }

  // Single capital letter prefixes (X-ray, H-bomb, A-frame vs U-turn, T-shirt)
  if (token.length === 1 && /^[A-Z]$/.test(token)) {
    return /^[AEFHILMNORSX]$/.test(token)
  }

  const w = token.toLowerCase()

  // Silent-h vowel-sound whitelist (herbivore has pronounced /h/ -> NOT matched)
  if (/^(honest|honor|honour|hour|heir|hors$|herb$|herbs$|herbal)/.test(w)) {
    return true
  }

  // Vowel-letter consonant-sound whitelist (/juː/ and /w/)
  // Deliberately avoids broad /^uni/ so unidentified/unimportant/uninformed/unintended/unusual stay vowel-sound.
  // Deliberately matches exact one/once/oneness so onerous/online/ongoing stay vowel-sound.
  if (
    /^(unic|unidirect|unif|unilat|union|uniq|unison|unisex|unit(?!em)|univ|unival|unanim|use|usa|usu|usurp|util|utop|utensil|ubiquit|ukulele|uranium|urolog|urethr|uter|eu[a-z]|ewe$|ewes$|one$|once$|oneness$|ouija)/.test(
      w,
    )
  ) {
    return false
  }

  return /^[aeiou]/.test(w)
}

function isMidSentenceCapitalA(textBeforeToken: string, rawArticle: string): boolean {
  if (rawArticle !== 'A') return false
  const trimmed = textBeforeToken.trimEnd()
  if (trimmed.length === 0) return false
  return !/[.!?:"'“‘(\[]$/.test(trimmed)
}

export function extractPrecedingArticle(sentence: string, phraseIndex: number): 'a' | 'an' | null {
  if (phraseIndex <= 0) return null
  const before = sentence.slice(0, phraseIndex)
  const match = before.match(/(?:^|[\s(\["'“‘—–])(a|an)\s+["'“‘(\[]?$/i)
  if (!match) return null

  const rawArticle = match[1]
  const matchStart = match.index ?? 0
  const articleOffsetInMatch = match[0].toLowerCase().indexOf(rawArticle.toLowerCase())
  const textBeforeArticle = before.slice(0, matchStart + articleOffsetInMatch)
  if (isMidSentenceCapitalA(textBeforeArticle, rawArticle)) {
    return null
  }

  return rawArticle.toLowerCase() as 'a' | 'an'
}

export function checkArticleFit(
  sentence: string,
  phrase: string,
  candidate: string,
): { ok: boolean; reason?: string } {
  const phraseIndex = sentence.indexOf(phrase)
  if (phraseIndex >= 0) {
    const preceding = extractPrecedingArticle(sentence, phraseIndex)
    if (preceding) {
      if (/^(?:a|an)\s+/i.test(candidate.trim())) {
        return {
          ok: false,
          reason: `double article: sentence already precedes phrase with "${preceding}" and candidate "${candidate}" also starts with an indefinite article`,
        }
      }
      const vowel = startsWithVowelSound(candidate)
      if (preceding === 'a' && vowel) {
        return {
          ok: false,
          reason: `article mismatch: preceding "a" conflicts with vowel-sound candidate "${candidate}"`,
        }
      }
      if (preceding === 'an' && !vowel) {
        return {
          ok: false,
          reason: `article mismatch: preceding "an" conflicts with consonant-sound candidate "${candidate}"`,
        }
      }
    }
  }

  // Internal article check within multi-word candidate
  const internalRe = /(?:^|[\s(\["'“‘—–])(a|an)\s+([a-zA-Z0-9][a-zA-Z0-9'-]*)/gi
  let m: RegExpExecArray | null
  while ((m = internalRe.exec(candidate)) !== null) {
    const rawArticle = m[1]
    const nextWord = m[2]
    const articleOffsetInMatch = m[0].toLowerCase().indexOf(rawArticle.toLowerCase())
    const textBeforeArticle = candidate.slice(0, m.index + articleOffsetInMatch)
    if (isMidSentenceCapitalA(textBeforeArticle, rawArticle)) {
      continue
    }
    const art = rawArticle.toLowerCase()
    const vowel = startsWithVowelSound(nextWord)
    if (art === 'a' && vowel) {
      return {
        ok: false,
        reason: `internal article mismatch in "${candidate}": "a ${nextWord}" should use "an"`,
      }
    }
    if (art === 'an' && !vowel) {
      return {
        ok: false,
        reason: `internal article mismatch in "${candidate}": "an ${nextWord}" should use "a"`,
      }
    }
  }

  return { ok: true }
}

export function checkCapitalizationFit(
  originalPhrase: string,
  candidate: string,
): { ok: boolean; reason?: string } {
  const origClean = originalPhrase.trim().replace(/^["'“‘(\[]+/, '')
  const candClean = candidate.trim().replace(/^["'“‘(\[]+/, '')
  if (!origClean || !candClean) {
    return { ok: false, reason: 'empty phrase or candidate for capitalization check' }
  }

  const origFirst = origClean[0]
  const candFirst = candClean[0]

  // Case A: Original starts uppercase -> candidate must start uppercase
  if (/^[A-Z]$/.test(origFirst)) {
    if (!/^[A-Z]$/.test(candFirst)) {
      return {
        ok: false,
        reason: `capitalization mismatch: original "${originalPhrase}" starts uppercase, but candidate "${candidate}" starts with "${candFirst}"`,
      }
    }
    return { ok: true }
  }

  // Case B: Original starts lowercase -> candidate must start lowercase unless whitelisted
  if (/^[a-z]$/.test(origFirst)) {
    if (/^[A-Z]$/.test(candFirst)) {
      const firstTokenRaw = candClean.split(/\s+/)[0] ?? ''
      const firstTokenAlpha = firstTokenRaw.replace(/[^a-zA-Z'-]/g, '')

      // All-caps acronym (e.g., AI, DNA, GPS, NASA, EU, US, UK)
      if (/^[A-Z]{2,}$/.test(firstTokenAlpha)) {
        return { ok: true }
      }
      // Single uppercase letter hyphenated prefix (e.g., X-ray, U-turn)
      if (/^[A-Z]-/.test(firstTokenRaw)) {
        return { ok: true }
      }
      // Standalone pronoun I / contractions
      if (/^I(?:'m|'ve|'ll|'d)?$/.test(firstTokenAlpha)) {
        return { ok: true }
      }
      // Curated proper noun / nationality / calendar whitelist
      const baseWord = firstTokenAlpha.replace(/'s$/, '')
      if (LOWERCASE_CAPITALIZED_WHITELIST.has(baseWord)) {
        return { ok: true }
      }

      return {
        ok: false,
        reason: `capitalization mismatch: original "${originalPhrase}" starts lowercase, but candidate "${candidate}" starts uppercase`,
      }
    }
  }

  return { ok: true }
}

/**
 * Pure mirror of `getPassageSections` (without importing `src/lib/*`).
 * - 모의고사: 1 section for the whole passage
 * - 교과서: 1 section per subheading
 */
export function getPracticeSections(passage: Passage): PracticeSectionLite[] {
  const shortLabel = (passage.collection.split('·').pop() ?? passage.label).trim()
  if (passage.source === '모의고사') {
    return [
      {
        sectionId: passage.id,
        passageId: passage.id,
        label: shortLabel,
        startIndex: 0,
        sentences: passage.sentences,
      },
    ]
  }

  const sections: PracticeSectionLite[] = []
  let currentStart = 0
  let currentSub: string | undefined
  let bucket: PassageSentence[] = []

  const flush = () => {
    if (bucket.length === 0) return
    const secName = currentSub ?? '도입'
    sections.push({
      sectionId: `${passage.id}::${sections.length}`,
      passageId: passage.id,
      label: `${shortLabel}-${secName}`,
      subheading: currentSub,
      startIndex: currentStart,
      sentences: bucket,
    })
  }

  passage.sentences.forEach((sentence, idx) => {
    if (sentence.subheading && bucket.length > 0) {
      flush()
      currentStart = idx
      currentSub = sentence.subheading
      bucket = [sentence]
    } else {
      if (sentence.subheading) currentSub = sentence.subheading
      bucket.push(sentence)
    }
  })
  flush()

  return sections
}

interface CorpusFocusMeta {
  key: string
  file: string
  source: 'mock' | 'textbook'
  passageId: string
  sentenceIndex: number
  sentence: PassageSentence
  focus: FocusUnit
  isUnionEligible: boolean
}

function collectCorpusAndRunRule1(
  mockPassages: readonly Passage[],
  textbookPassages: readonly Passage[],
  errors: QaError[],
): {
  focusMap: Map<string, CorpusFocusMeta>
  mockPassageIds: Set<string>
  textbookPassageIds: Set<string>
  allPassageIds: Set<string>
  units: PracticeSectionLite[]
  stats: Record<string, number>
} {
  const focusMap = new Map<string, CorpusFocusMeta>()
  const mockPassageIds = new Set<string>()
  const textbookPassageIds = new Set<string>()
  const allPassageIds = new Set<string>()
  const units: PracticeSectionLite[] = []

  let mockSentences = 0
  let textbookSentences = 0
  let mockFocus = 0
  let textbookFocus = 0
  let unionEligibleFocus = 0

  const inspectGroup = (
    passages: readonly Passage[],
    file: string,
    source: 'mock' | 'textbook',
  ) => {
    const groupIds = source === 'mock' ? mockPassageIds : textbookPassageIds

    for (const passage of passages) {
      if (!passage.id || passage.id.trim() !== passage.id) {
        errors.push({
          rule: 'RULE-1',
          file,
          key: String(passage.id),
          message: 'passage.id must be a non-empty trimmed string',
        })
      } else if (allPassageIds.has(passage.id)) {
        errors.push({
          rule: 'RULE-1',
          file,
          key: passage.id,
          message: `duplicate passage.id "${passage.id}"`,
        })
      } else {
        allPassageIds.add(passage.id)
        groupIds.add(passage.id)
      }

      if (!Array.isArray(passage.sentences) || passage.sentences.length === 0) {
        errors.push({
          rule: 'RULE-1',
          file,
          key: passage.id,
          message: 'passage.sentences must be a non-empty array',
        })
        continue
      }

      if (source === 'mock') mockSentences += passage.sentences.length
      else textbookSentences += passage.sentences.length

      units.push(...getPracticeSections(passage))

      passage.sentences.forEach((sentence, sentenceIndex) => {
        const sentenceSeenKeys = new Set<string>()
        const focusList = Array.isArray(sentence.focus) ? sentence.focus : []

        for (const focus of focusList) {
          if (source === 'mock') mockFocus += 1
          else textbookFocus += 1

          const phrase = focus.phrase
          const key = makeVocabTransformKey(passage.id, sentenceIndex, phrase ?? '')

          if (typeof phrase !== 'string' || phrase.trim().length === 0 || phrase !== phrase.trim()) {
            errors.push({
              rule: 'RULE-1',
              file,
              key,
              message: `focus.phrase must be a non-empty trimmed string (got ${JSON.stringify(phrase)})`,
            })
            continue
          }

          if (
            typeof focus.meaning !== 'string' ||
            focus.meaning.trim().length === 0 ||
            focus.meaning !== focus.meaning.trim()
          ) {
            errors.push({
              rule: 'RULE-1',
              file,
              key,
              message: `focus.meaning must be a non-empty trimmed string (got ${JSON.stringify(focus.meaning)})`,
            })
          }

          if (!sentence.en.includes(phrase)) {
            errors.push({
              rule: 'RULE-1',
              file,
              key,
              message: `sentence.en does not contain exact focus.phrase "${phrase}"`,
            })
          }

          if (sentenceSeenKeys.has(key)) {
            errors.push({
              rule: 'RULE-1',
              file,
              key,
              message: `duplicate focus key "${key}" within the same sentence`,
            })
          } else {
            sentenceSeenKeys.add(key)
          }

          const parsed = parseVocabTransformKey(key)
          if (
            !parsed ||
            parsed.passageId !== passage.id ||
            parsed.sentenceIndex !== sentenceIndex ||
            parsed.phrase !== phrase
          ) {
            errors.push({
              rule: 'RULE-1',
              file,
              key,
              message: `canonical key roundtrip failed for "${key}"`,
            })
          }

          const validGrade =
            typeof focus.grade === 'number' &&
            Number.isInteger(focus.grade) &&
            focus.grade >= 1 &&
            focus.grade <= 5
          if (!validGrade) {
            errors.push({
              rule: 'RULE-1',
              file,
              key,
              message: `focus.grade must be an explicit integer in 1..5 (got ${JSON.stringify(focus.grade)})`,
            })
          }

          if (focus.isKeyword !== undefined && typeof focus.isKeyword !== 'boolean') {
            errors.push({
              rule: 'RULE-1',
              file,
              key,
              message: `focus.isKeyword must be boolean when provided (got ${typeof focus.isKeyword})`,
            })
          }

          const isUnionEligible =
            (validGrade && (focus.grade as number) <= 4) || focus.isKeyword === true
          if (isUnionEligible) unionEligibleFocus += 1

          if (!focusMap.has(key)) {
            focusMap.set(key, {
              key,
              file,
              source,
              passageId: passage.id,
              sentenceIndex,
              sentence,
              focus,
              isUnionEligible,
            })
          }
        }
      })
    }
  }

  inspectGroup(mockPassages, MOCK_FILE, 'mock')
  inspectGroup(textbookPassages, TEXTBOOK_FILE, 'textbook')

  return {
    focusMap,
    mockPassageIds,
    textbookPassageIds,
    allPassageIds,
    units,
    stats: {
      mockPassages: mockPassages.length,
      textbookPassages: textbookPassages.length,
      units: units.length,
      mockSentences,
      textbookSentences,
      mockFocus,
      textbookFocus,
      totalFocus: mockFocus + textbookFocus,
      unionEligibleFocus,
    },
  }
}

export function validatePhase0(
  mockPassages: readonly Passage[],
  textbookPassages: readonly Passage[],
): ValidationResult {
  const errors: QaError[] = []
  const { stats } = collectCorpusAndRunRule1(mockPassages, textbookPassages, errors)
  return {
    ok: errors.length === 0,
    mode: 'phase0',
    errors,
    stats,
  }
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let x = Math.imul(t ^ (t >>> 15), 1 | t)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

export function validateFullBanks(
  mockPassages: readonly Passage[],
  textbookPassages: readonly Passage[],
  banks: GeneratedBanks,
  options?: { runsPerUnit?: number },
): ValidationResult {
  const errors: QaError[] = []
  const runsPerUnit = options?.runsPerUnit ?? 5

  // RULE-1: Phase 0 corpus validation
  const { focusMap, mockPassageIds, textbookPassageIds, allPassageIds, units, stats } =
    collectCorpusAndRunRule1(mockPassages, textbookPassages, errors)

  const vocabMock: VocabTransformMap = isPlainRecord(banks?.vocabTransformsMock)
    ? banks.vocabTransformsMock
    : {}
  const vocabTextbook: VocabTransformMap = isPlainRecord(banks?.vocabTransformsTextbook)
    ? banks.vocabTransformsTextbook
    : {}
  const allVocab: VocabTransformMap = isPlainRecord(banks?.allVocabTransforms)
    ? banks.allVocabTransforms
    : {}

  if (!isPlainRecord(banks?.vocabTransformsMock)) {
    errors.push({
      rule: 'RULE-2',
      file: GENERATED_INDEX_REL,
      key: 'vocabTransformsMock',
      message: 'vocabTransformsMock must be an object map',
    })
  }
  if (!isPlainRecord(banks?.vocabTransformsTextbook)) {
    errors.push({
      rule: 'RULE-2',
      file: GENERATED_INDEX_REL,
      key: 'vocabTransformsTextbook',
      message: 'vocabTransformsTextbook must be an object map',
    })
  }
  if (!isPlainRecord(banks?.allVocabTransforms)) {
    errors.push({
      rule: 'RULE-2',
      file: GENERATED_INDEX_REL,
      key: 'allVocabTransforms',
      message: 'allVocabTransforms must be an object map',
    })
  }

  // RULE-2: 100% Vocab Transform Coverage & Key Consistency
  for (const meta of focusMap.values()) {
    const bucketName = meta.source === 'mock' ? 'vocabTransformsMock' : 'vocabTransformsTextbook'
    const bucket = meta.source === 'mock' ? vocabMock : vocabTextbook
    const tierNote = meta.isUnionEligible
      ? 'union-required (grade <= 4 || isKeyword)'
      : 'grade-5 non-keyword (full 100% focus coverage)'

    if (!Object.prototype.hasOwnProperty.call(bucket, meta.key)) {
      errors.push({
        rule: 'RULE-2',
        file: `src/content/generated/${bucketName}`,
        key: meta.key,
        message: `missing vocab transform entry for ${tierNote}`,
      })
    }
    if (!Object.prototype.hasOwnProperty.call(allVocab, meta.key)) {
      errors.push({
        rule: 'RULE-2',
        file: 'src/content/generated/allVocabTransforms',
        key: meta.key,
        message: `missing vocab transform entry in allVocabTransforms for ${tierNote}`,
      })
    }
  }

  const checkMapKeys = (
    mapObj: VocabTransformMap,
    mapName: string,
    expectedSource: 'mock' | 'textbook' | 'any',
  ) => {
    for (const key of Object.keys(mapObj)) {
      const parsed = parseVocabTransformKey(key)
      if (!parsed) {
        errors.push({
          rule: 'RULE-2',
          file: `src/content/generated/${mapName}`,
          key,
          message: 'malformed vocab transform key (expected `${passageId}:${sentenceIndex}:${phrase}`)',
        })
        continue
      }
      const meta = focusMap.get(key)
      if (!meta) {
        errors.push({
          rule: 'RULE-2',
          file: `src/content/generated/${mapName}`,
          key,
          message: 'orphan key does not match any corpus focus expression',
        })
        continue
      }
      if (expectedSource !== 'any' && meta.source !== expectedSource) {
        errors.push({
          rule: 'RULE-2',
          file: `src/content/generated/${mapName}`,
          key,
          message: `bucket mismatch: key belongs to ${meta.source}, not ${expectedSource}`,
        })
      }
      if (expectedSource !== 'any' && !Object.prototype.hasOwnProperty.call(allVocab, key)) {
        errors.push({
          rule: 'RULE-2',
          file: 'src/content/generated/allVocabTransforms',
          key,
          message: `key present in ${mapName} is missing from allVocabTransforms`,
        })
      }
      if (expectedSource === 'any') {
        const expectedBucket = meta.source === 'mock' ? vocabMock : vocabTextbook
        const expectedBucketName =
          meta.source === 'mock' ? 'vocabTransformsMock' : 'vocabTransformsTextbook'
        if (!Object.prototype.hasOwnProperty.call(expectedBucket, key)) {
          errors.push({
            rule: 'RULE-2',
            file: `src/content/generated/${expectedBucketName}`,
            key,
            message: `key present in allVocabTransforms is missing from ${expectedBucketName}`,
          })
        }
      }
    }
  }

  checkMapKeys(vocabMock, 'vocabTransformsMock', 'mock')
  checkMapKeys(vocabTextbook, 'vocabTransformsTextbook', 'textbook')
  checkMapKeys(allVocab, 'allVocabTransforms', 'any')

  // RULE-3, RULE-4, RULE-5, RULE-6 across allVocabTransforms
  let vocabCandidateCount = 0
  let phoneticArticleChecks = 0
  const globalSkewUsage = new Map<string, string[]>()

  for (const [key, entry] of Object.entries(allVocab)) {
    const parsed = parseVocabTransformKey(key)
    const meta = focusMap.get(key)
    const originalPhrase = meta?.focus.phrase ?? parsed?.phrase ?? ''
    const fileLabel =
      meta?.source === 'mock'
        ? 'src/content/generated/vocabTransformsMock'
        : meta?.source === 'textbook'
          ? 'src/content/generated/vocabTransformsTextbook'
          : 'src/content/generated/allVocabTransforms'

    if (!isPlainRecord(entry)) {
      errors.push({
        rule: 'RULE-3',
        file: fileLabel,
        key,
        message: 'vocab transform entry must be an object with syn/ant/skew arrays',
      })
      continue
    }

    const seenInEntry = new Map<string, TransformKind>()
    const origNorm = originalPhrase ? normalizeText(originalPhrase) : ''

    for (const kind of TRANSFORM_KINDS) {
      const list = (entry as unknown as Record<string, unknown>)[kind]
      if (!Array.isArray(list)) {
        errors.push({
          rule: 'RULE-3',
          file: fileLabel,
          key,
          message: `entry.${kind} must be an array`,
        })
        continue
      }
      if (list.length < 3) {
        errors.push({
          rule: 'RULE-3',
          file: fileLabel,
          key,
          message: `entry.${kind} must have >= 3 candidates (got ${list.length})`,
        })
      }

      for (let i = 0; i < list.length; i += 1) {
        const cand = list[i]
        if (typeof cand !== 'string' || cand.trim().length === 0 || cand !== cand.trim()) {
          errors.push({
            rule: 'RULE-3',
            file: fileLabel,
            key: `${key}#${kind}[${i}]`,
            message: `candidate must be a non-empty trimmed string (got ${JSON.stringify(cand)})`,
          })
          continue
        }

        vocabCandidateCount += 1
        const norm = normalizeText(cand)

        if (origNorm && norm === origNorm) {
          errors.push({
            rule: 'RULE-3',
            file: fileLabel,
            key: `${key}#${kind}[${i}]`,
            message: `candidate "${cand}" matches original phrase "${originalPhrase}" (case-insensitive)`,
          })
        }

        const prevKind = seenInEntry.get(norm)
        if (prevKind) {
          const dupScope =
            prevKind === kind
              ? `intra-bucket duplicate in ${kind}`
              : `cross-bucket collision (${prevKind} vs ${kind})`
          errors.push({
            rule: 'RULE-3',
            file: fileLabel,
            key: `${key}#${kind}[${i}]`,
            message: `${dupScope}: "${cand}"`,
          })
        } else {
          seenInEntry.set(norm, kind)
        }

        // RULE-4: Phonetic a/an fit
        if (meta) {
          phoneticArticleChecks += 1
          const artCheck = checkArticleFit(meta.sentence.en, meta.focus.phrase, cand)
          if (!artCheck.ok) {
            errors.push({
              rule: 'RULE-4',
              file: fileLabel,
              key: `${key}#${kind}[${i}]`,
              message: artCheck.reason ?? `article mismatch for "${cand}"`,
            })
          }
        }

        // RULE-5: Capitalization preservation
        if (originalPhrase) {
          const capCheck = checkCapitalizationFit(originalPhrase, cand)
          if (!capCheck.ok) {
            errors.push({
              rule: 'RULE-5',
              file: fileLabel,
              key: `${key}#${kind}[${i}]`,
              message: capCheck.reason ?? `capitalization mismatch for "${cand}"`,
            })
          }
        }

        // Accumulate RULE-6 global skew reuse
        if (kind === 'skew') {
          const usedKeys = globalSkewUsage.get(norm)
          if (usedKeys) usedKeys.push(key)
          else globalSkewUsage.set(norm, [key])
        }
      }
    }
  }

  // RULE-6: Global skew reuse cap <= 4
  let maxSkewReuse = 0
  for (const [normSkew, usedKeys] of globalSkewUsage.entries()) {
    maxSkewReuse = Math.max(maxSkewReuse, usedKeys.length)
    if (usedKeys.length > MAX_SKEW_REUSE) {
      const sample = usedKeys.slice(0, 6).join(', ')
      errors.push({
        rule: 'RULE-6',
        file: 'src/content/generated/allVocabTransforms',
        key: `skew:${normSkew}`,
        message: `skew candidate "${normSkew}" appears ${usedKeys.length} times (max ${MAX_SKEW_REUSE}); keys: ${sample}`,
      })
    }
  }

  // RULE-7: 제목·주장 Bank Integrity & Exact 4:10 Ratio
  const titleMock: TitleQuestion[] = Array.isArray(banks?.titleBankMock) ? banks.titleBankMock : []
  const titleTextbook: TitleQuestion[] = Array.isArray(banks?.titleBankTextbook)
    ? banks.titleBankTextbook
    : []
  const allTitles: TitleQuestion[] = Array.isArray(banks?.allTitleQuestions)
    ? banks.allTitleQuestions
    : []

  if (!Array.isArray(banks?.titleBankMock)) {
    errors.push({
      rule: 'RULE-7',
      file: GENERATED_INDEX_REL,
      key: 'titleBankMock',
      message: 'titleBankMock must be an array',
    })
  }
  if (!Array.isArray(banks?.titleBankTextbook)) {
    errors.push({
      rule: 'RULE-7',
      file: GENERATED_INDEX_REL,
      key: 'titleBankTextbook',
      message: 'titleBankTextbook must be an array',
    })
  }
  if (!Array.isArray(banks?.allTitleQuestions)) {
    errors.push({
      rule: 'RULE-7',
      file: GENERATED_INDEX_REL,
      key: 'allTitleQuestions',
      message: 'allTitleQuestions must be an array',
    })
  }

  const expectedIdsFromBuckets = new Set<string>()
  for (const q of titleMock) {
    if (!mockPassageIds.has(q?.passageId)) {
      errors.push({
        rule: 'RULE-7',
        file: 'src/content/generated/titleBankMock',
        key: q?.id ?? '<unknown>',
        message: `titleBankMock item has non-mock passageId "${q?.passageId}"`,
      })
    }
    if (typeof q?.id === 'string') expectedIdsFromBuckets.add(q.id)
  }
  for (const q of titleTextbook) {
    if (!textbookPassageIds.has(q?.passageId)) {
      errors.push({
        rule: 'RULE-7',
        file: 'src/content/generated/titleBankTextbook',
        key: q?.id ?? '<unknown>',
        message: `titleBankTextbook item has non-textbook passageId "${q?.passageId}"`,
      })
    }
    if (typeof q?.id === 'string') expectedIdsFromBuckets.add(q.id)
  }

  if (allTitles.length !== titleMock.length + titleTextbook.length) {
    errors.push({
      rule: 'RULE-7',
      file: 'src/content/generated/allTitleQuestions',
      key: 'count',
      message: `allTitleQuestions.length (${allTitles.length}) !== titleBankMock.length (${titleMock.length}) + titleBankTextbook.length (${titleTextbook.length})`,
    })
  }

  const seenTitleIds = new Set<string>()
  const countsByPassageLang = new Map<string, { en: number; ko: number }>()
  for (const pid of allPassageIds) {
    countsByPassageLang.set(pid, { en: 0, ko: 0 })
  }
  const seenFingerprints = new Set<string>()
  const seenCorrectByPassageLang = new Map<string, Set<string>>()

  for (let qi = 0; qi < allTitles.length; qi += 1) {
    const q = allTitles[qi]
    const qKey = typeof q?.id === 'string' && q.id.trim() ? q.id : `index:${qi}`
    const qFile = mockPassageIds.has(q?.passageId)
      ? 'src/content/generated/titleBankMock'
      : textbookPassageIds.has(q?.passageId)
        ? 'src/content/generated/titleBankTextbook'
        : 'src/content/generated/allTitleQuestions'

    if (typeof q?.id !== 'string' || q.id.trim().length === 0 || q.id !== q.id.trim()) {
      errors.push({
        rule: 'RULE-7',
        file: qFile,
        key: qKey,
        message: 'TitleQuestion.id must be a non-empty trimmed string',
      })
    } else if (seenTitleIds.has(q.id)) {
      errors.push({
        rule: 'RULE-7',
        file: qFile,
        key: q.id,
        message: `duplicate TitleQuestion.id "${q.id}"`,
      })
    } else {
      seenTitleIds.add(q.id)
      if (!expectedIdsFromBuckets.has(q.id)) {
        errors.push({
          rule: 'RULE-7',
          file: 'src/content/generated/allTitleQuestions',
          key: q.id,
          message: 'question in allTitleQuestions is missing from titleBankMock / titleBankTextbook',
        })
      }
    }

    if (!allPassageIds.has(q?.passageId)) {
      errors.push({
        rule: 'RULE-7',
        file: qFile,
        key: qKey,
        message: `unknown passageId "${q?.passageId}"`,
      })
    }

    const validLang = q?.lang === 'en' || q?.lang === 'ko'
    if (!validLang) {
      errors.push({
        rule: 'RULE-7',
        file: qFile,
        key: qKey,
        message: `invalid lang "${String(q?.lang)}" (expected "en" | "ko")`,
      })
    } else if (countsByPassageLang.has(q.passageId)) {
      countsByPassageLang.get(q.passageId)![q.lang] += 1
    }

    if (!VALID_TITLE_STYLES.has(q?.style as TitleStyle)) {
      errors.push({
        rule: 'RULE-7',
        file: qFile,
        key: qKey,
        message: `invalid style "${String(q?.style)}" (expected ${TITLE_STYLES.join(' | ')})`,
      })
    }

    if (!Array.isArray(q?.options) || q.options.length !== 5) {
      errors.push({
        rule: 'RULE-7',
        file: qFile,
        key: qKey,
        message: `options must contain exactly 5 items (got ${Array.isArray(q?.options) ? q.options.length : typeof q?.options})`,
      })
      continue
    }

    let correctCount = 0
    let correctNormText = ''
    const optionNorms = new Set<string>()
    const normalizedTexts: string[] = []

    q.options.forEach((opt, oi) => {
      const oKey = `${qKey}#opt[${oi}]`
      if (!isPlainRecord(opt)) {
        errors.push({
          rule: 'RULE-7',
          file: qFile,
          key: oKey,
          message: 'option must be an object',
        })
        return
      }

      if (typeof opt.isCorrect !== 'boolean') {
        errors.push({
          rule: 'RULE-7',
          file: qFile,
          key: oKey,
          message: `option.isCorrect must be boolean (got ${typeof opt.isCorrect})`,
        })
      } else if (opt.isCorrect) {
        correctCount += 1
      }

      if (typeof opt.text !== 'string' || opt.text.trim().length === 0 || opt.text !== opt.text.trim()) {
        errors.push({
          rule: 'RULE-7',
          file: qFile,
          key: oKey,
          message: 'option.text must be a non-empty trimmed string',
        })
      } else {
        const normOpt = normalizeText(opt.text)
        normalizedTexts.push(normOpt)
        if (optionNorms.has(normOpt)) {
          errors.push({
            rule: 'RULE-7',
            file: qFile,
            key: oKey,
            message: `duplicate option text within question: "${opt.text}"`,
          })
        } else {
          optionNorms.add(normOpt)
        }

        if (opt.isCorrect === true) {
          correctNormText = normOpt
        }

        if (q.lang === 'en') {
          if (!/[A-Za-z]{2,}/.test(opt.text) || HANGUL_RE.test(opt.text)) {
            errors.push({
              rule: 'RULE-7',
              file: qFile,
              key: oKey,
              message: `EN option text failed language sanity check: "${opt.text}"`,
            })
          }
        } else if (q.lang === 'ko') {
          if (!HANGUL_RE.test(opt.text)) {
            errors.push({
              rule: 'RULE-7',
              file: qFile,
              key: oKey,
              message: `KO option text must contain Hangul: "${opt.text}"`,
            })
          }
        }
      }

      if (
        typeof opt.reason !== 'string' ||
        opt.reason.trim().length === 0 ||
        opt.reason !== opt.reason.trim() ||
        !HANGUL_RE.test(opt.reason)
      ) {
        errors.push({
          rule: 'RULE-7',
          file: qFile,
          key: oKey,
          message: 'option.reason must be a non-empty trimmed Korean explanation',
        })
      }

      if (opt.isCorrect === false) {
        if (!VALID_TRAP_TYPES.has(opt.trapType as TrapType)) {
          errors.push({
            rule: 'RULE-7',
            file: qFile,
            key: oKey,
            message: `distractor option must have valid trapType (${TRAP_TYPES.join(' | ')}), got ${JSON.stringify(opt.trapType)}`,
          })
        }
      } else if (opt.isCorrect === true && opt.trapType !== undefined) {
        errors.push({
          rule: 'RULE-7',
          file: qFile,
          key: oKey,
          message: `correct option must omit trapType (got ${JSON.stringify(opt.trapType)})`,
        })
      }
    })

    if (correctCount !== 1) {
      errors.push({
        rule: 'RULE-7',
        file: qFile,
        key: qKey,
        message: `question must have exactly 1 option with isCorrect === true (got ${correctCount})`,
      })
    }

    if (validLang && normalizedTexts.length === 5) {
      const fingerprint = `${q.passageId}::${q.lang}::${[...normalizedTexts].sort().join('||')}`
      if (seenFingerprints.has(fingerprint)) {
        errors.push({
          rule: 'RULE-7',
          file: qFile,
          key: qKey,
          message: `duplicate 5-option fingerprint for (${q.passageId}, ${q.lang})`,
        })
      } else {
        seenFingerprints.add(fingerprint)
      }
    }

    if (validLang && correctCount === 1 && correctNormText) {
      const bucketKey = `${q.passageId}::${q.lang}`
      let set = seenCorrectByPassageLang.get(bucketKey)
      if (!set) {
        set = new Set<string>()
        seenCorrectByPassageLang.set(bucketKey, set)
      }
      if (set.has(correctNormText)) {
        errors.push({
          rule: 'RULE-7',
          file: qFile,
          key: qKey,
          message: `duplicate correct answer text within (${q.passageId}, ${q.lang})`,
        })
      } else {
        set.add(correctNormText)
      }
    }
  }

  for (const id of expectedIdsFromBuckets) {
    if (!seenTitleIds.has(id)) {
      errors.push({
        rule: 'RULE-7',
        file: 'src/content/generated/allTitleQuestions',
        key: id,
        message: 'question in titleBankMock/titleBankTextbook is missing from allTitleQuestions',
      })
    }
  }

  // Exact 4:10 ratio minimums: Mock >=5 EN & >=5 KO; Textbook >=2 EN & >=2 KO
  for (const pid of mockPassageIds) {
    const counts = countsByPassageLang.get(pid) ?? { en: 0, ko: 0 }
    if (counts.en < 5) {
      errors.push({
        rule: 'RULE-7',
        file: 'src/content/generated/titleBankMock',
        key: `${pid}:en`,
        message: `mock passage requires >= 5 EN 제목·주장 questions (got ${counts.en})`,
      })
    }
    if (counts.ko < 5) {
      errors.push({
        rule: 'RULE-7',
        file: 'src/content/generated/titleBankMock',
        key: `${pid}:ko`,
        message: `mock passage requires >= 5 KO 제목·주장 questions (got ${counts.ko})`,
      })
    }
  }
  for (const pid of textbookPassageIds) {
    const counts = countsByPassageLang.get(pid) ?? { en: 0, ko: 0 }
    if (counts.en < 2) {
      errors.push({
        rule: 'RULE-7',
        file: 'src/content/generated/titleBankTextbook',
        key: `${pid}:en`,
        message: `textbook lesson requires >= 2 EN 제목·주장 questions (4:10 ratio, got ${counts.en})`,
      })
    }
    if (counts.ko < 2) {
      errors.push({
        rule: 'RULE-7',
        file: 'src/content/generated/titleBankTextbook',
        key: `${pid}:ko`,
        message: `textbook lesson requires >= 2 KO 제목·주장 questions (4:10 ratio, got ${counts.ko})`,
      })
    }
  }

  // RULE-8: levelTestBank Integrity & Grade Balance
  const levelBank: LevelTestQuestion[] = Array.isArray(banks?.levelTestBank)
    ? banks.levelTestBank
    : []
  if (!Array.isArray(banks?.levelTestBank)) {
    errors.push({
      rule: 'RULE-8',
      file: GENERATED_INDEX_REL,
      key: 'levelTestBank',
      message: 'levelTestBank must be an array',
    })
  }

  const levelGradeCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  const seenLevelIds = new Set<string>()
  const seenLevelPhrases = new Set<string>()

  levelBank.forEach((item, idx) => {
    const itemKey = typeof item?.id === 'string' && item.id.trim() ? item.id : `index:${idx}`
    const ltFile = 'src/content/generated/levelTestBank.ts'

    if (typeof item?.id !== 'string' || item.id.trim().length === 0 || item.id !== item.id.trim()) {
      errors.push({
        rule: 'RULE-8',
        file: ltFile,
        key: itemKey,
        message: 'LevelTestQuestion.id must be a non-empty trimmed string',
      })
    } else if (seenLevelIds.has(item.id)) {
      errors.push({
        rule: 'RULE-8',
        file: ltFile,
        key: item.id,
        message: `duplicate LevelTestQuestion.id "${item.id}"`,
      })
    } else {
      seenLevelIds.add(item.id)
    }

    if (
      typeof item?.grade !== 'number' ||
      !Number.isInteger(item.grade) ||
      item.grade < 1 ||
      item.grade > 5
    ) {
      errors.push({
        rule: 'RULE-8',
        file: ltFile,
        key: itemKey,
        message: `grade must be an integer in 1..5 (got ${JSON.stringify(item?.grade)})`,
      })
    } else {
      levelGradeCounts[item.grade] += 1
    }

    if (
      typeof item?.phrase !== 'string' ||
      item.phrase.trim().length === 0 ||
      item.phrase !== item.phrase.trim()
    ) {
      errors.push({
        rule: 'RULE-8',
        file: ltFile,
        key: itemKey,
        message: 'phrase must be a non-empty trimmed string',
      })
    } else {
      const normPhrase = normalizeText(item.phrase)
      if (seenLevelPhrases.has(normPhrase)) {
        errors.push({
          rule: 'RULE-8',
          file: ltFile,
          key: itemKey,
          message: `duplicate phrase "${item.phrase}" in levelTestBank`,
        })
      } else {
        seenLevelPhrases.add(normPhrase)
      }
    }

    const validAnswer =
      typeof item?.answer === 'string' &&
      item.answer.trim().length > 0 &&
      item.answer === item.answer.trim() &&
      HANGUL_RE.test(item.answer)
    if (!validAnswer) {
      errors.push({
        rule: 'RULE-8',
        file: ltFile,
        key: itemKey,
        message: 'answer must be a non-empty trimmed Korean string',
      })
    }

    if (!Array.isArray(item?.distractors) || item.distractors.length !== 3) {
      errors.push({
        rule: 'RULE-8',
        file: ltFile,
        key: itemKey,
        message: `distractors must contain exactly 3 items (got ${Array.isArray(item?.distractors) ? item.distractors.length : typeof item?.distractors})`,
      })
    } else {
      const ansNorm = validAnswer ? normalizeText(item.answer) : ''
      const seenDistractors = new Set<string>()
      item.distractors.forEach((d, di) => {
        if (typeof d !== 'string' || d.trim().length === 0 || d !== d.trim() || !HANGUL_RE.test(d)) {
          errors.push({
            rule: 'RULE-8',
            file: ltFile,
            key: `${itemKey}#distractors[${di}]`,
            message: 'distractor must be a non-empty trimmed Korean string',
          })
          return
        }
        const dNorm = normalizeText(d)
        if (ansNorm && dNorm === ansNorm) {
          errors.push({
            rule: 'RULE-8',
            file: ltFile,
            key: `${itemKey}#distractors[${di}]`,
            message: `distractor "${d}" duplicates answer "${item.answer}"`,
          })
        }
        if (seenDistractors.has(dNorm)) {
          errors.push({
            rule: 'RULE-8',
            file: ltFile,
            key: `${itemKey}#distractors[${di}]`,
            message: `duplicate distractor "${d}"`,
          })
        } else {
          seenDistractors.add(dNorm)
        }
      })
    }

    if (item?.sourcePassageId !== undefined && !allPassageIds.has(item.sourcePassageId)) {
      errors.push({
        rule: 'RULE-8',
        file: ltFile,
        key: itemKey,
        message: `unknown sourcePassageId "${item.sourcePassageId}"`,
      })
    }
  })

  for (const grade of [1, 2, 3, 4, 5]) {
    if (levelGradeCounts[grade] < 20) {
      errors.push({
        rule: 'RULE-8',
        file: 'src/content/generated/levelTestBank.ts',
        key: `grade:${grade}`,
        message: `grade ${grade} requires >= 20 questions (got ${levelGradeCounts[grade]})`,
      })
    }
  }

  // RULE-9: Deterministic Simulated Vocab Substitution Across All 28 Units
  let simulatedRuns = 0
  let simulatedSlots = 0

  units.forEach((unit, unitIdx) => {
    for (let runIdx = 0; runIdx < runsPerUnit; runIdx += 1) {
      simulatedRuns += 1
      const rng = mulberry32((unitIdx + 1) * 1009 + (runIdx + 1) * 9176)
      let slotsCount = 0

      unit.sentences.forEach((sentence, localIdx) => {
        const globalIdx = unit.startIndex + localIdx
        const eligible = sentence.focus.filter(
          (f) =>
            (typeof f.grade === 'number' && f.grade <= 4) || f.isKeyword === true,
        )
        if (eligible.length === 0) return

        const chosen = eligible[Math.floor(rng() * eligible.length)]
        const key = makeVocabTransformKey(unit.passageId, globalIdx, chosen.phrase)
        const entry = allVocab[key] as VocabTransformEntry | undefined

        if (!entry) {
          errors.push({
            rule: 'RULE-9',
            file: 'scripts/validate-banks.mts(sim)',
            key: `${unit.sectionId}#run${runIdx}#${key}`,
            message: 'missing vocab transform entry during simulated run',
          })
          return
        }

        // Deterministically exercise syn, ant, and skew across the 5 runs
        const kind: TransformKind = TRANSFORM_KINDS[(runIdx + localIdx) % TRANSFORM_KINDS.length]
        const pool = Array.isArray(entry[kind]) ? entry[kind] : []
        if (pool.length === 0) {
          errors.push({
            rule: 'RULE-9',
            file: 'scripts/validate-banks.mts(sim)',
            key: `${unit.sectionId}#run${runIdx}#${key}`,
            message: `empty ${kind} pool during simulated run`,
          })
          return
        }

        const displayPhrase = pool[Math.floor(rng() * pool.length)]
        if (typeof displayPhrase !== 'string' || displayPhrase.trim().length === 0) {
          errors.push({
            rule: 'RULE-9',
            file: 'scripts/validate-banks.mts(sim)',
            key: `${unit.sectionId}#run${runIdx}#${key}`,
            message: `invalid candidate selected from ${kind} during simulated run`,
          })
          return
        }

        const pos = sentence.en.indexOf(chosen.phrase)
        if (pos < 0) {
          errors.push({
            rule: 'RULE-9',
            file: 'scripts/validate-banks.mts(sim)',
            key: `${unit.sectionId}#run${runIdx}#${key}`,
            message: `phrase "${chosen.phrase}" not found in sentence.en`,
          })
          return
        }

        const rendered =
          sentence.en.slice(0, pos) +
          displayPhrase +
          sentence.en.slice(pos + chosen.phrase.length)

        if (rendered === sentence.en || !rendered.includes(displayPhrase)) {
          errors.push({
            rule: 'RULE-9',
            file: 'scripts/validate-banks.mts(sim)',
            key: `${unit.sectionId}#run${runIdx}#${key}`,
            message: `substitution produced unchanged or malformed output for "${displayPhrase}"`,
          })
        }

        if (!/  /.test(sentence.en) && /  /.test(rendered)) {
          errors.push({
            rule: 'RULE-9',
            file: 'scripts/validate-banks.mts(sim)',
            key: `${unit.sectionId}#run${runIdx}#${key}`,
            message: `substitution introduced double space: "${rendered}"`,
          })
        }

        const artCheck = checkArticleFit(sentence.en, chosen.phrase, displayPhrase)
        if (!artCheck.ok) {
          errors.push({
            rule: 'RULE-9',
            file: 'scripts/validate-banks.mts(sim)',
            key: `${unit.sectionId}#run${runIdx}#${key}`,
            message: artCheck.reason ?? `article fit failed for "${displayPhrase}"`,
          })
        }

        const capCheck = checkCapitalizationFit(chosen.phrase, displayPhrase)
        if (!capCheck.ok) {
          errors.push({
            rule: 'RULE-9',
            file: 'scripts/validate-banks.mts(sim)',
            key: `${unit.sectionId}#run${runIdx}#${key}`,
            message: capCheck.reason ?? `capitalization fit failed for "${displayPhrase}"`,
          })
        }

        slotsCount += 1
        simulatedSlots += 1
      })

      if (slotsCount < 1) {
        errors.push({
          rule: 'RULE-9',
          file: 'scripts/validate-banks.mts(sim)',
          key: `${unit.sectionId}#run${runIdx}`,
          message: 'simulated run produced 0 substituted vocab slots',
        })
      }
    }
  })

  return {
    ok: errors.length === 0,
    mode: 'full',
    errors,
    stats: {
      ...stats,
      vocabEntries: Object.keys(allVocab).length,
      vocabCandidates: vocabCandidateCount,
      phoneticArticleChecks,
      maxSkewReuse,
      titleMock: titleMock.length,
      titleTextbook: titleTextbook.length,
      titleTotal: allTitles.length,
      levelTestTotal: levelBank.length,
      simulatedRuns,
      simulatedSlots,
    },
  }
}

const REQUIRED_BANK_EXPORTS = [
  'vocabTransformsMock',
  'vocabTransformsTextbook',
  'allVocabTransforms',
  'titleBankMock',
  'titleBankTextbook',
  'allTitleQuestions',
  'levelTestBank',
] as const

export async function loadGeneratedBanks(indexFileUrl?: string): Promise<GeneratedBanks> {
  ensureTsExtensionHook()
  const resolvedUrl =
    indexFileUrl ?? new URL('../src/content/generated/index.ts', import.meta.url).href
  const filePath = resolvedUrl.startsWith('file:') ? fileURLToPath(resolvedUrl) : resolvedUrl

  if (!fs.existsSync(filePath)) {
    throw new Error(`generated bank barrel file not found: ${GENERATED_INDEX_REL}`)
  }

  const mod = (await import(resolvedUrl)) as Record<string, unknown>
  const missing = REQUIRED_BANK_EXPORTS.filter((name) => mod[name] === undefined)
  if (missing.length > 0) {
    throw new Error(`missing required exports in ${GENERATED_INDEX_REL}: ${missing.join(', ')}`)
  }

  return {
    vocabTransformsMock: mod.vocabTransformsMock as VocabTransformMap,
    vocabTransformsTextbook: mod.vocabTransformsTextbook as VocabTransformMap,
    allVocabTransforms: mod.allVocabTransforms as VocabTransformMap,
    titleBankMock: mod.titleBankMock as TitleQuestion[],
    titleBankTextbook: mod.titleBankTextbook as TitleQuestion[],
    allTitleQuestions: mod.allTitleQuestions as TitleQuestion[],
    levelTestBank: mod.levelTestBank as LevelTestQuestion[],
  }
}

function isDirectEntry(): boolean {
  const entry = process.argv[1]
  if (!entry) return false
  try {
    return fs.realpathSync(entry) === fs.realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return pathToFileURL(path.resolve(entry)).href === import.meta.url
  }
}

function printResult(result: ValidationResult, asJson: boolean): void {
  if (asJson) {
    console.log(JSON.stringify(result, null, 2))
    return
  }

  const summary = Object.entries(result.stats)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ')

  if (result.ok) {
    console.log(`[QA PASS] mode=${result.mode} errors=0 (${summary})`)
  } else {
    console.error(`[QA FAIL] mode=${result.mode} errors=${result.errors.length} (${summary})`)
    for (const err of result.errors) {
      console.error(formatQaError(err))
    }
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  let mode: 'phase0' | 'full' = 'full'
  let asJson = false

  for (const arg of args) {
    if (arg === '--phase0') {
      mode = 'phase0'
    } else if (arg === '--full') {
      mode = 'full'
    } else if (arg === '--json') {
      asJson = true
    } else {
      console.error(
        `Unknown option: ${arg}\nUsage: node --experimental-strip-types scripts/validate-banks.mts [--phase0 | --full] [--json]`,
      )
      process.exit(2)
    }
  }

  if (mode === 'phase0') {
    const result = validatePhase0(mock2026SepG2Passages, textbookNeungyul2Passages)
    printResult(result, asJson)
    process.exit(result.ok ? 0 : 1)
  }

  let banks: GeneratedBanks
  try {
    banks = await loadGeneratedBanks()
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const result: ValidationResult = {
      ok: false,
      mode: 'full',
      errors: [
        {
          rule: 'RULE-2',
          file: GENERATED_INDEX_REL,
          key: '<load>',
          message,
        },
      ],
      stats: {},
    }
    printResult(result, asJson)
    process.exit(1)
  }

  const result = validateFullBanks(mock2026SepG2Passages, textbookNeungyul2Passages, banks)
  printResult(result, asJson)
  process.exit(result.ok ? 0 : 1)
}

if (isDirectEntry()) {
  void main()
}
