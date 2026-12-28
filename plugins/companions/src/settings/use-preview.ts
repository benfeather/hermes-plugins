import { useEffect, useRef } from 'react'

import { useSpeechTools } from './speech-context.tsx'

const PREVIEW = 'Hello, this is how I will sound when we talk.'

/**
 * Says one sentence in the voice of the profile's companion, on the page's own speaker. The agent never
 * hears of it.
 * @returns Speaks, and resolves once it was heard. It says nothing over a turn that started meanwhile,
 * or once the drawer is closed, which also cuts it off.
 */
export function usePreview(): () => Promise<void> {
  const { profile, output, isBusy } = useSpeechTools()
  const mayPlay = useRef(false)
  const isPlaying = useRef(false)
  useEffect(() => {
    mayPlay.current = !isBusy
    return () => {
      mayPlay.current = false
    }
  }, [isBusy])
  useEffect(
    () => () => {
      if (isPlaying.current) output.speaker.stop()
    },
    [output],
  )
  return async () => {
    const { audio } = await output.voice(profile, PREVIEW)
    const play = await output.speaker.load(audio)
    if (!mayPlay.current) return
    isPlaying.current = true
    try {
      await play()
    } finally {
      isPlaying.current = false
    }
  }
}
