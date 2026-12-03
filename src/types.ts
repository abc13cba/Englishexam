export type View = 'home' | 'passages' | 'review' | 'target' | 'audio'

export type LayoutMode = 'en-ko' | 'ko-en' | 'en-top' | 'ko-top'

export type TranslationMode = 'paired' | 'separate'

export type SourceType = '교과서' | '모의고사'

export type ReviewLevel = '최상' | '상' | '중' | '하'

export type FocusUnit = {
  /** Supabase focus_units.id. Seed data falls back to a content-based ID. */
  id?: string
  phrase: string
  meaning: string
  level?: ReviewLevel
}

export type PassageSentence = {
  /** Supabase passage_sentences.id, used when a sentence itself is a review card. */
  id?: string
  en: string
  ko: string
  focus: FocusUnit[]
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
  sentences: PassageSentence[]
}
