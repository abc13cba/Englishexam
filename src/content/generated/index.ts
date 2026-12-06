import type { TitleQuestion, VocabTransformMap } from './types'
import { levelTestBank } from './levelTestBank'
import { titleBankMockA } from './titleBankMockA'
import { titleBankMockB } from './titleBankMockB'
import { titleBankTextbook } from './titleBankTextbook'
import { vocabTransformsMockA } from './vocabTransformsMockA'
import { vocabTransformsMockB } from './vocabTransformsMockB'
import { vocabTransformsTextbook } from './vocabTransformsTextbook'

export {
  makeVocabTransformKey,
  parseVocabTransformKey,
  TITLE_STYLES,
  TRANSFORM_KINDS,
  TRAP_TYPES,
} from './types'

export type {
  GeneratedBanks,
  LevelTestQuestion,
  ParsedVocabTransformKey,
  TitleLang,
  TitleOption,
  TitleQuestion,
  TitleStyle,
  TransformKind,
  TrapType,
  VocabTransformEntry,
  VocabTransformKey,
  VocabTransformMap,
} from './types'

export const vocabTransformsMock: VocabTransformMap = {
  ...vocabTransformsMockA,
  ...vocabTransformsMockB,
}

export { vocabTransformsTextbook }

export const allVocabTransforms: VocabTransformMap = {
  ...vocabTransformsMock,
  ...vocabTransformsTextbook,
}

export const titleBankMock: TitleQuestion[] = [...titleBankMockA, ...titleBankMockB]

export { titleBankTextbook }

export const allTitleQuestions: TitleQuestion[] = [...titleBankMock, ...titleBankTextbook]

export { levelTestBank }
