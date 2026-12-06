export type View = 'home' | 'passages' | 'review' | 'target' | 'audio'

export type LayoutMode = 'en-ko' | 'ko-en' | 'en-top' | 'ko-top'

export type TranslationMode = 'paired' | 'separate'

export type SourceType = '교과서' | '모의고사'

export type ReviewLevel = '최상' | '상' | '중' | '하'

/** 1등급(최상) ~ 5등급(기초) */
export type VocabGrade = 1 | 2 | 3 | 4 | 5

export type FocusUnit = {
  /** Optional stable focus unit ID. Seed data falls back to a content-based ID. */
  id?: string
  phrase: string
  meaning: string
  /** Expression selected from the classroom notes. */
  teacher?: boolean
  level?: ReviewLevel
  grade?: VocabGrade
  /** 5등급 기초 어휘여도 지문 핵심 반복 키워드이면 어휘 변형에 포함 */
  isKeyword?: boolean
}

export type PassageSentence = {
  /** Optional stable sentence ID, used when a sentence itself is a review card. */
  id?: string
  /** Optional subheading that begins at this sentence (e.g. textbook section titles). */
  subheading?: string
  subheadingKo?: string
  en: string
  ko: string
  focus: FocusUnit[]
  teacherFocus?: FocusUnit[]
}

export type Passage = {
  id: string
  source: SourceType
  collection: string
  label: string
  title: string
  topic: string
  readMinutes: number
  published: boolean
  /** Optional distractor titles for 5-choice title practice when a source has few lessons. */
  distractorTitles?: { en: string; ko: string }[]
  sentences: PassageSentence[]
}
