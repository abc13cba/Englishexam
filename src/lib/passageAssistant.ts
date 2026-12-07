
export type PassageAssistantRequest =
  | { passageId: string; action: 'summary' }
  | { passageId: string; action: 'question'; question: string; sentence?: number }

export type PassageAssistantResponse = {
  points: {
    text: string
    evidence: { sentence: number; quote: string }[]
  }[]
}

export const PASSAGE_ASSISTANT_QUESTION_LIMIT = 400
