import type { TitleQuestion, VocabTransformMap } from './types.ts'
import { levelTestBank } from './levelTestBank.ts'
import { titleBankMockA } from './titleBankMockA.ts'
import { titleBankMockB } from './titleBankMockB.ts'
import { titleBankTextbook } from './titleBankTextbook.ts'
import { vocabTransformsMockA } from './vocabTransformsMockA.ts'
import { vocabTransformsMockB } from './vocabTransformsMockB.ts'
import { vocabTransformsTextbook } from './vocabTransformsTextbook.ts'

export {
  makeVocabTransformKey,
  parseVocabTransformKey,
  TITLE_STYLES,
  TRANSFORM_KINDS,
  TRAP_TYPES,
} from './types.ts'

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
} from './types.ts'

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
