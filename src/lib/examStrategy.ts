export const examStrategyReminderKey = 'readon-exam-strategy-dismissed-day'
const strategyCalendar = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
})

// High-school year 2 objective questions, in the order of the source sheet.
export const examSamples = [
  { label: 'LY-21m', questions: 21 },
  { label: '21m', questions: 22 },
  { label: '21f', questions: 22 },
  { label: '22m', questions: 22 },
] as const

// Assign each source row to one main skill so the aggregate counts each question once.
export const strategySkills = [
  {
    label: '지문 전체 뜻 이해', tab: '지문', counts: [8, 8, 10, 12],
    types: '내용 일치, 흐름과 무관한 문장, 구·문장 빈칸, 지칭 대상, 이어질 내용 추론',
  },
  {
    label: '본문 표현 체화', tab: '지문', counts: [4, 3, 0, 4],
    types: '본문 표현 그대로 나온 어휘 오류·단어 빈칸, 문맥 속 단어 뜻, 뜻이 같은 표현',
  },
  {
    label: '무작위 배열', tab: '유형연습', counts: [4, 5, 3, 0],
    types: '문장 순서, 문장 삽입',
  },
  {
    label: '제목·주장', tab: '유형연습', counts: [2, 2, 4, 2],
    types: '제목, 주장, 요지',
  },
  {
    label: '어휘 변형', tab: '유형연습', counts: [1, 2, 4, 3],
    types: '바뀐 단어의 어휘 오류, 변형된 본문·요약문 단어 빈칸, 요약문에 쓰이지 않는 단어',
  },
] as const

export const examQuestionTotal = examSamples.reduce((sum, exam) => sum + exam.questions, 0)
export const skillQuestionCount = (skill: typeof strategySkills[number]) =>
  skill.counts.reduce<number>((sum, count) => sum + count, 0)
export const coveredQuestionTotal = strategySkills.reduce((sum, skill) => sum + skillQuestionCount(skill), 0)
export const averageQuestions = (count: number) => Number((count / examSamples.length).toFixed(1))

export function examStrategyDay(date = new Date()) {
  return strategyCalendar.format(date)
}

export function examStrategyDismissedToday() {
  try {
    return localStorage.getItem(examStrategyReminderKey) === examStrategyDay()
  } catch {
    return false
  }
}

export function dismissExamStrategyToday() {
  try {
    localStorage.setItem(examStrategyReminderKey, examStrategyDay())
  } catch {
    // Closing the current reminder still works when storage is unavailable.
  }
}
