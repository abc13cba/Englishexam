import index from '../content/generated/meaningSuggestions.json'
import type { Passage } from '../types.ts'

const contextualIndex: Record<string, Record<string, Record<string, string[]>>> = index

function normalizedExpression(expression: string) {
  return expression.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ')
}

export function suggestMeanings(passage: Passage, sentenceIndex: number, selected: string) {
  const sentence = passage.sentences[sentenceIndex]
  if (!sentence) return null
  const phrase = normalizedExpression(selected)
  const authored = [...new Set(sentence.focus
    .filter((item) => normalizedExpression(item.phrase) === phrase)
    .map((item) => item.meaning.trim())
    .filter(Boolean))]
  if (authored.length > 0) return { label: '지문에 등록된 뜻', meanings: authored.slice(0, 2) }

  if (!/^[a-z]+(?:'[a-z]+)?$/.test(phrase)) return null
  const meanings = contextualIndex[passage.id]?.[sentenceIndex]?.[phrase]
  return meanings?.length ? { label: '문맥 추천', meanings } : null
}
