export const REVIEW_MODES = ['cram', 'exam', 'steady'] as const
export type ReviewMode = (typeof REVIEW_MODES)[number]

export const CRAM_STYLES = ['focused', 'sweep'] as const
export type CramStyle = (typeof CRAM_STYLES)[number]
export const DEFAULT_CRAM_STYLE: CramStyle = 'focused'

export function isCramStyle(value: unknown): value is CramStyle {
  return value === 'focused' || value === 'sweep'
}

export const CRAM_STYLE_LABELS: Record<CramStyle, string> = {
  focused: '한 지문 집중',
  sweep: '범위 훑기',
}

export const CRAM_STYLE_DESCRIPTIONS: Record<CramStyle, string> = {
  focused: '한 지문의 표현을 먼저 보고, 헷갈린 표현을 다시 봐요.',
  sweep: '모의고사는 지문별, 교과서는 소제목별로 표현을 1개씩 봐요. 한 바퀴를 다 돈 뒤 헷갈린 표현만 다시 볼 수 있어요.',
}

export const DEFAULT_REVIEW_MODE: ReviewMode = 'exam'

export function isReviewMode(value: unknown): value is ReviewMode {
  return typeof value === 'string' && REVIEW_MODES.some((mode) => mode === value)
}

export const REVIEW_MODE_LABELS: Record<ReviewMode, string> = {
  cram: '시험 직전',
  exam: '시험 대비',
  steady: '장기 학습',
}

export const REVIEW_MODE_DESCRIPTIONS: Record<ReviewMode, string> = {
  cram: '공부한 횟수는 기록하고 기존 복습 날짜는 유지해요.',
  exam: '평가한 항목의 복습 간격을 더 짧게 잡아요. 다음 복습은 최대 14일 이내로 정해져요.',
  steady: '기억이 잘 나는 표현과 지문은 더 긴 간격으로 복습해요.',
}
