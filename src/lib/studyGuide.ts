import { createContext } from 'react'

export const guideSections = [
  { label: '소개', topics: ['intro'] },
  { label: '홈', topics: ['home'] },
  { label: '지문', topics: ['passage', 'expressions', 'recall'] },
  { label: '유형연습', topics: ['arr', 'ttl', 'voc'] },
  { label: '기말 전략', topics: ['strategy'] },
] as const

export type GuideLesson = typeof guideSections[number]['topics'][number]
export type GuideTopic = GuideLesson | 'vocabulary' | 'trash' | 'level' | 'login' | 'account' | 'admin'

export const StudyGuideContext = createContext<(topic: GuideTopic) => void>(() => undefined)
