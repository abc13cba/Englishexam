import { mock2026SepG2Passages } from './content/mock2026SepG2'
import { textbookNeungyul2Passages } from './content/textbookNeungyul2'
import type { Passage } from './types'

export const passages: Passage[] = [...textbookNeungyul2Passages, ...mock2026SepG2Passages]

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
