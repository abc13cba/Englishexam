import type { VocabGrade } from '../../types'

export type TransformKind = 'syn' | 'ant' | 'skew'

export const TRANSFORM_KINDS = ['syn', 'ant', 'skew'] as const

/** Canonical key format: `${passageId}:${globalSentenceIndex}:${phrase}` */
export type VocabTransformKey = `${string}:${number}:${string}`

export interface VocabTransformEntry {
  /** >= 3 contextual synonyms/paraphrases (exact grammatical, article & case fit) */
  syn: [string, string, string, ...string[]]
  /** >= 3 contextual antonyms (exact grammatical, article & case fit) */
  ant: [string, string, string, ...string[]]
  /** >= 3 unrelated same-POS distractors (global reuse <= 4 across entire bank) */
  skew: [string, string, string, ...string[]]
}

export type VocabTransformMap = Record<string, VocabTransformEntry>

export type TrapType =
  | 'too-narrow'
  | 'too-broad'
  | 'polarity-flip'
  | 'topic-drift'

export const TRAP_TYPES = [
  'too-narrow',
  'too-broad',
  'polarity-flip',
  'topic-drift',
] as const

export type TitleLang = 'en' | 'ko'

export type TitleStyle = 'title' | 'claim' | 'gist'

export const TITLE_STYLES = ['title', 'claim', 'gist'] as const

export interface TitleOption {
  text: string
  isCorrect: boolean
  /** Required when isCorrect === false; omit when isCorrect === true */
  trapType?: TrapType
  /** Concise Korean explanation (why correct or which trap) */
  reason: string
}

export interface TitleQuestion {
  /** Unique ID, e.g. 'mock-2026-09-18:en:1' or 'tb-neungyul-2-l2:ko:2' */
  id: string
  /** Matches Passage.id */
  passageId: string
  lang: TitleLang
  /** Unified 제목·주장·요지 question flavor */
  style: TitleStyle
  /** Exact 5 options, exact 1 isCorrect === true */
  options: [TitleOption, TitleOption, TitleOption, TitleOption, TitleOption]
}

export interface LevelTestQuestion {
  /** Unique ID, e.g. 'lt-g1-01' */
  id: string
  grade: VocabGrade
  phrase: string
  /** Korean meaning */
  answer: string
  /** Exact 3 non-synonymous Korean meanings */
  distractors: [string, string, string]
  sourcePassageId?: string
}

export interface GeneratedBanks {
  vocabTransformsMock: VocabTransformMap
  vocabTransformsTextbook: VocabTransformMap
  allVocabTransforms: VocabTransformMap
  titleBankMock: TitleQuestion[]
  titleBankTextbook: TitleQuestion[]
  allTitleQuestions: TitleQuestion[]
  levelTestBank: LevelTestQuestion[]
}

export interface ParsedVocabTransformKey {
  passageId: string
  sentenceIndex: number
  phrase: string
}

/**
 * Builds the canonical vocab transform lookup key.
 * `sentenceIndex` MUST be the 0-based global index inside `passage.sentences`.
 */
export function makeVocabTransformKey(
  passageId: string,
  sentenceIndex: number,
  phrase: string,
): VocabTransformKey {
  return `${passageId}:${sentenceIndex}:${phrase}`
}

/**
 * Parses a canonical `${passageId}:${sentenceIndex}:${phrase}` key.
 * Safe even if `phrase` contains colons.
 */
export function parseVocabTransformKey(key: string): ParsedVocabTransformKey | null {
  const firstColon = key.indexOf(':')
  if (firstColon <= 0) return null
  const secondColon = key.indexOf(':', firstColon + 1)
  if (secondColon <= firstColon + 1) return null
  const passageId = key.slice(0, firstColon)
  const idxRaw = key.slice(firstColon + 1, secondColon)
  if (!/^\d+$/.test(idxRaw)) return null
  const sentenceIndex = Number(idxRaw)
  const phrase = key.slice(secondColon + 1)
  if (!phrase) return null
  return { passageId, sentenceIndex, phrase }
}
