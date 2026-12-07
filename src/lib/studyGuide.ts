import { createContext } from 'react'

export const guideChapters = ['intro', 'home', 'passage', 'expressions', 'recall', 'arr', 'ttl', 'voc', 'strategy'] as const
export type GuideChapter = typeof guideChapters[number]
export type GuideTopic = GuideChapter | 'vocabulary' | 'trash' | 'level' | 'login' | 'account' | 'admin'

export const StudyGuideContext = createContext<(topic: GuideTopic) => void>(() => undefined)
