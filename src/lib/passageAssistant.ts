export type PassageAssistantHistoryTurn = {
  question: string
  answer: string
}

export type PassageAssistantRequest =
  | { passageId: string; action: 'summary' }
  | { passageId: string; action: 'question'; question: string; sentence?: number; history?: PassageAssistantHistoryTurn[] }

export type PassageAssistantResponse = {
  points: {
    text: string
    evidence: { sentence: number; quote: string }[]
  }[]
}

export const PASSAGE_ASSISTANT_QUESTION_LIMIT = 400
export const PASSAGE_ASSISTANT_HISTORY_LIMIT = 3
export const PASSAGE_ASSISTANT_HISTORY_ANSWER_LIMIT = 800
