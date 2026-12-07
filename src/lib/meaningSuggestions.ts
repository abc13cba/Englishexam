import contextualIndex from '../content/generated/meaningSuggestions.json'
import alignmentIndex from '../content/generated/contextAlignments.json'
import type { Passage } from '../types'

const contextual: Record<string, Record<number, Record<string, string[]>>> = contextualIndex
const aligned: Record<string, Record<number, number[][]>> = alignmentIndex
const wordPattern = /[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu

function normalizedExpression(expression: string) {
  return expression.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ')
}

export function suggestMeanings(passage: Passage, sentenceIndex: number, selected: string, start: number) {
  const sentence = passage.sentences[sentenceIndex]
  if (!sentence) return null
  const phrase = normalizedExpression(selected)
  const authored = [...new Set([...sentence.focus, ...(sentence.teacherFocus ?? [])]
    .filter((item) => normalizedExpression(item.phrase) === phrase)
    .map((item) => item.meaning.trim())
    .filter(Boolean))]
  if (authored.length > 0) return { label: '지문에 등록된 뜻', meanings: authored.slice(0, 2) }

  const meanings = contextual[passage.id]?.[sentenceIndex]?.[phrase]
  if (meanings?.length) return { label: '문맥 추천', meanings }

  const end = start + selected.length
  const links = aligned[passage.id]?.[sentenceIndex] ?? []
  const selectedWords = [...selected.matchAll(wordPattern)]
  const matches = links.filter(([lo, hi]) => lo >= start && hi <= end)
  if (matches.length >= Math.ceil(selectedWords.length / 2) && matches.length > 0) {
    const from = Math.min(...matches.map((link) => link[2]))
    const to = Math.max(...matches.map((link) => link[3]))
    const gloss = sentence.ko.slice(from, to)
    const glossWords = [...gloss.matchAll(wordPattern)].length
    const startTargets = new Set(matches.map((link) => link[2]))
    if (glossWords <= startTargets.size + 2 && /[가-힣]/.test(gloss)) {
      return { label: '문맥 추천 · 지문 해석에서', meanings: [gloss] }
    }
  }

  return { label: '문장 해석', meanings: [], context: sentence.ko }
}
