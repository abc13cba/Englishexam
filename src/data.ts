import { mock2026SepG2Passages } from './content/mock2026SepG2'
import type { Passage } from './types'

export const passages: Passage[] = [
  {
    id: 'humanitas',
    source: '교과서',
    collection: '영어Ⅱ · Lesson 3',
    label: '본문 01',
    title: 'A Home Where Generations Meet',
    topic: '세대가 함께 사는 네덜란드의 요양 시설 Humanitas',
    readMinutes: 6,
    published: true,
    sentences: [
      {
        en: 'Humanitas is a yellow brick house located in the city of Deventer, the Netherlands.',
        ko: 'Humanitas는 네덜란드 데벤터시에 위치한 노란 벽돌 건물이다.',
        focus: [{ phrase: 'be located in', meaning: '~에 위치하다', level: '하' }],
      },
      {
        en: 'It is a care center that houses more than 160 elderly residents who require assistance.',
        ko: '이곳은 도움이 필요한 160명 이상의 노인들이 거주하는 요양 시설이다.',
        focus: [
          { phrase: 'house', meaning: '거주 공간을 제공하다', level: '중' },
          { phrase: 'require assistance', meaning: '도움을 필요로 하다', level: '최상' },
        ],
      },
      {
        en: 'Along with its supportive environment, Humanitas offers something unusual: young neighbors.',
        ko: 'Humanitas는 따뜻한 돌봄 환경과 더불어 젊은 이웃이라는 특별한 요소를 제공한다.',
        focus: [{ phrase: 'along with', meaning: '~와 더불어', level: '하' }],
      },
      {
        en: 'At Humanitas, elderly residents share their living space with university students.',
        ko: 'Humanitas에서 노인 거주자들은 대학생들과 생활 공간을 함께 쓴다.',
        focus: [{ phrase: 'share A with B', meaning: 'A를 B와 공유하다', level: '하' }],
      },
      {
        en: 'This unique intergenerational living project began in 2012 after budget cuts reduced funding for care homes.',
        ko: '이 독특한 세대 통합 주거 프로젝트는 예산 삭감으로 요양 시설 지원금이 줄어든 2012년에 시작되었다.',
        focus: [
          { phrase: 'intergenerational', meaning: '세대 간의', level: '상' },
          { phrase: 'budget cuts', meaning: '예산 삭감', level: '중' },
        ],
      },
      {
        en: 'The director offered students free accommodation in return for spending time with the elderly residents.',
        ko: '시설장은 학생들이 노인들과 시간을 보내는 대가로 무료 숙소를 제공했다.',
        focus: [
          { phrase: 'accommodation', meaning: '숙소', level: '중' },
          { phrase: 'in return for', meaning: '~의 대가로', level: '하' },
        ],
      },
    ],
  },
  ...mock2026SepG2Passages,
]

export const weeklyStudy = [
  { day: '월', minutes: 28 },
  { day: '화', minutes: 42 },
  { day: '수', minutes: 34 },
  { day: '목', minutes: 55 },
  { day: '금', minutes: 39 },
  { day: '토', minutes: 64 },
  { day: '일', minutes: 22 },
]

export const titleChoices = [
  { id: 1, text: 'A Care Home That Bridges Generations', correct: true },
  { id: 2, text: 'Why Young People Avoid Community Life', correct: false },
  { id: 3, text: 'Free Rooms, Shared Time, Mutual Benefit', correct: true },
  { id: 4, text: 'The End of Elderly Care in the Netherlands', correct: false },
  { id: 5, text: 'An Intergenerational Solution to Budget Cuts', correct: true },
  { id: 6, text: 'University Housing Becomes More Expensive', correct: false },
]

export const orderSentences = [
  { id: 'a', text: 'To fill the gap, the director looked for a sustainable solution.', order: 2 },
  { id: 'b', text: 'Budget cuts had reduced several essential care programs.', order: 1 },
  { id: 'c', text: 'Students were offered rooms in return for time with residents.', order: 3 },
  { id: 'd', text: 'The arrangement became a genuine win-win for both generations.', order: 4 },
]
