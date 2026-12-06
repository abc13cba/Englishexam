import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mock2026SepG2Passages } from '../src/content/mock2026SepG2.ts'
import { textbookNeungyul2Passages } from '../src/content/textbookNeungyul2.ts'

const manifest = JSON.parse(readFileSync(new URL('../src/content/passageAudio.json', import.meta.url), 'utf8'))
const passages = [...mock2026SepG2Passages, ...textbookNeungyul2Passages]
assert.equal(Object.keys(manifest).length, passages.length, 'The audio index must cover every passage')

for (const passage of passages) {
  const audio = manifest[passage.id]
  assert.ok(audio, `Missing audio for ${passage.id}`)
  const text = passage.sentences.map((sentence) => sentence.en).join('\n')
  const textHash = createHash('sha256').update(text).digest('hex')
  assert.equal(audio.textHash, textHash, `Regenerate audio after changing ${passage.id}`)
  assert.equal(audio.cues.length, passage.sentences.length + 1, `Invalid cue count for ${passage.id}`)
  assert.equal(audio.cues[0], 0, `Invalid starting cue for ${passage.id}`)
  for (let i = 1; i < audio.cues.length; i += 1) {
    assert.ok(Number.isFinite(audio.cues[i]) && audio.cues[i] > audio.cues[i - 1], `Invalid cue ${i} for ${passage.id}`)
  }
  const file = readFileSync(new URL(`../public/audio/passages/${audio.file}`, import.meta.url))
  const fileHash = createHash('sha256').update(file).digest('hex').slice(0, 12)
  assert.equal(audio.file, `${passage.id}-${fileHash}.mp3`, `Unexpected audio file for ${passage.id}`)
}

console.log(`Verified English audio and timing for ${passages.length} passages`)
