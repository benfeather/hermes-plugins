// What the page asks of the browser before Hermes' recorder opens the microphone. That recorder tells
// the user of a refusal in a message of its own, and the page nothing.

async function permission(): Promise<PermissionState> {
  try {
    return (await navigator.permissions.query({ name: 'microphone' })).state
  } catch {
    // A browser that does not know the name is one to ask
    return 'prompt'
  }
}

function isRefusal(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'NotAllowedError' || error.name === 'SecurityError')
  )
}

/**
 * Asks the user for the microphone, unless they have answered before.
 * @returns Whether it was refused. Any other fault is left for the recorder to meet and explain.
 */
export async function isMicrophoneRefused(): Promise<boolean> {
  // An insecure page has no microphone to ask for
  if (!('mediaDevices' in navigator)) return false
  const state = await permission()
  if (state !== 'prompt') return state === 'denied'
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    for (const track of stream.getTracks()) track.stop()
    return false
  } catch (error) {
    return isRefusal(error)
  }
}
