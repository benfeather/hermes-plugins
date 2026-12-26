// The page's half of mic-check.sh: notes, in order, when the page's sound starts and stops and when it
// asks for the microphone.
const log: string[] = []

const noteCalls = <Kind extends object>(
  kind: Kind,
  method: string & keyof Kind,
  note: string,
): void => {
  const original: unknown = Reflect.get(kind, method)
  if (typeof original !== 'function') throw new TypeError(`There is no ${method} to note.`)
  Object.defineProperty(kind, method, {
    configurable: true,
    value(this: Kind, ...args: unknown[]): unknown {
      log.push(note)
      return Reflect.apply(original, this, args)
    },
  })
}
noteCalls(AudioBufferSourceNode.prototype, 'start', 'sound')
noteCalls(AudioBufferSourceNode.prototype, 'stop', 'silence')
noteCalls(MediaDevices.prototype, 'getUserMedia', 'microphone')

const all = (selector: string): readonly HTMLElement[] => [
  ...document.querySelectorAll<HTMLElement>(selector),
]

const micCheck = {
  log: (): readonly string[] => log,
  state: (): string | undefined => all('.companions')[0]?.dataset['state'],
  // The transcript's entries, each as who said it and what
  entries: (): readonly string[] =>
    all('.companions-transcript li').map(
      (entry) => `${entry.dataset['role']}: ${entry.textContent}`,
    ),
  alert: (): string => all('.companions [role=alert]')[0]?.textContent ?? '',
}
Object.assign(window, { micCheck })
