export const REVIEW_MODES = ['cram', 'exam', 'steady'] as const
export type ReviewMode = (typeof REVIEW_MODES)[number]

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
  cram: '선택한 범위를 바로 반복해요. 기존 복습 날짜는 그대로 두고 공부한 횟수는 기록해요.',
  exam: '평가한 항목의 복습 간격을 더 짧게 잡아요. 다음 복습은 최대 14일 이내로 정해져요.',
  steady: '기억이 잘 나는 표현과 지문은 더 긴 간격으로 복습해요.',
}
