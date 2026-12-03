import type { Passage } from '../types'
import { supabase } from './supabase'

type DbFocus = {
  id: string
  sort_order: number
  phrase: string
  meaning: string
  level: '최상' | '상' | '중' | '하'
}

type DbSentence = {
  id: string
  sort_order: number
  en: string
  ko: string
  focus_units: DbFocus[] | null
}

type DbPassage = {
  id: string
  source: Passage['source']
  collection: string
  label: string
  title: string
  topic: string
  read_minutes: number
  published: boolean
  sort_order: number
  passage_sentences: DbSentence[] | null
}

export async function fetchPublishedPassages(): Promise<Passage[] | null> {
  if (!supabase) return null

  const { data, error } = await supabase
    .from('passages')
    .select('id, source, collection, label, title, topic, read_minutes, published, sort_order, passage_sentences(id, sort_order, en, ko, focus_units(id, sort_order, phrase, meaning, level))')
    .eq('published', true)
    .order('sort_order')

  if (error) {
    console.error('공개 지문을 불러오지 못했습니다.', error.message)
    return null
  }

  const passages = ((data ?? []) as DbPassage[]).map((passage) => ({
    id: passage.id,
    source: passage.source,
    collection: passage.collection,
    label: passage.label,
    title: passage.title,
    topic: passage.topic,
    readMinutes: passage.read_minutes,
    published: passage.published,
    sentences: (passage.passage_sentences ?? []).sort((a, b) => a.sort_order - b.sort_order).map((sentence) => ({
      id: sentence.id,
      en: sentence.en,
      ko: sentence.ko,
      focus: (sentence.focus_units ?? []).sort((a, b) => a.sort_order - b.sort_order).map((focus) => ({ id: focus.id, phrase: focus.phrase, meaning: focus.meaning, level: focus.level })),
    })),
  }))

  return passages.length ? passages : null
}
