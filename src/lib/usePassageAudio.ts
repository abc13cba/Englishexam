import { useCallback, useEffect, useRef, useState } from 'react'

export interface PassageAudio {
  file: string
  cues: number[]
}

type Playback = {
  mode: 'passage' | 'sentence'
  status: 'loading' | 'playing'
  index: number
}

type Session = {
  controller: AbortController
  source: AudioBufferSourceNode | null
  frame: number
}

export function usePassageAudio(onError: () => void) {
  const [playback, setPlayback] = useState<Playback | null>(null)
  const contextRef = useRef<AudioContext | null>(null)
  const sessionRef = useRef<Session | null>(null)
  const cachedAudio = useRef<{ file: string; buffer: AudioBuffer } | null>(null)

  const cancelSession = useCallback(() => {
    const session = sessionRef.current
    if (!session) return
    sessionRef.current = null
    session.controller.abort()
    cancelAnimationFrame(session.frame)
    if (session.source) {
      session.source.onended = null
      session.source.stop()
      session.source.disconnect()
    }
  }, [])

  const stop = useCallback(() => {
    cancelSession()
    setPlayback(null)
  }, [cancelSession])

  useEffect(() => () => {
    cancelSession()
    const context = contextRef.current
    if (context && context.state !== 'closed') void context.close().catch(() => {})
    contextRef.current = null
  }, [cancelSession])

  const play = useCallback(async (asset: PassageAudio, sentenceIndex?: number) => {
    stop()
    const mode = sentenceIndex === undefined ? 'passage' : 'sentence'
    const index = sentenceIndex ?? 0
    const offset = asset.cues[index]
    const duration = asset.cues[index + 1] - offset
    const session: Session = { controller: new AbortController(), source: null, frame: 0 }
    sessionRef.current = session
    setPlayback({ mode, status: 'loading', index })

    try {
      const context = (contextRef.current ??= new AudioContext())
      // Resume before awaiting the download so browsers can use the tap's activation.
      const ready = context.state === 'running' ? Promise.resolve() : context.resume()
      const loadBuffer = async () => {
        if (cachedAudio.current?.file === asset.file) return cachedAudio.current.buffer
        const response = await fetch(`${import.meta.env.BASE_URL}audio/passages/${asset.file}`, {
          signal: session.controller.signal,
        })
        if (!response.ok) throw new Error('Passage audio could not be loaded')
        return context.decodeAudioData(await response.arrayBuffer())
      }
      const [buffer] = await Promise.all([loadBuffer(), ready])
      if (sessionRef.current !== session) return
      cachedAudio.current = { file: asset.file, buffer }

      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(context.destination)
      source.onended = () => {
        source.disconnect()
        session.source = null
        if (sessionRef.current === session) stop()
      }

      const startedAt = context.currentTime
      if (mode === 'sentence') source.start(startedAt, offset, duration)
      else source.start(startedAt, offset)
      session.source = source
      setPlayback({ mode, status: 'playing', index })

      if (mode === 'passage') {
        let currentIndex = index
        const trackSentence = () => {
          if (sessionRef.current !== session) return
          const time = context.currentTime - startedAt + offset
          let nextIndex = currentIndex
          while (nextIndex + 2 < asset.cues.length && time >= asset.cues[nextIndex + 1]) nextIndex += 1
          if (nextIndex !== currentIndex) {
            currentIndex = nextIndex
            setPlayback({ mode, status: 'playing', index: currentIndex })
          }
          session.frame = requestAnimationFrame(trackSentence)
        }
        session.frame = requestAnimationFrame(trackSentence)
      }
    } catch {
      if (sessionRef.current === session) {
        stop()
        onError()
      }
    }
  }, [onError, stop])

  return { playback, play, stop }
}
