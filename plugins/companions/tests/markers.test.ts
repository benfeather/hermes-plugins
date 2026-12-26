import { expect, it } from 'vitest'

import { readMarkers } from '../src/speech/markers.ts'

// The words each marker of a complete text stands before
function marked(raw: string): readonly (readonly [emotion: string, before: string])[] {
  const { text, marks } = readMarkers(raw, true)
  return marks.map(({ at, emotion }) => [emotion, text.slice(at)])
}

it('takes the markers out, and knows where each one stood', () => {
  const raw = '[face:happy] It works. [face:sad] Then it broke.\n\n[face:angry]\nAgain!'
  expect(readMarkers(raw, true).text).toBe('It works. Then it broke.\n\nAgain!')
  expect(marked(raw)).toStrictEqual([
    ['happy', 'It works. Then it broke.\n\nAgain!'],
    ['sad', 'Then it broke.\n\nAgain!'],
    ['angry', 'Again!'],
  ])
})

it('keeps the space between two sentences when the marker has only one beside it', () => {
  expect(readMarkers('It works.[face:sad] It broke.', true).text).toBe('It works. It broke.')
  expect(marked('It works.[face:sad] It broke.')).toStrictEqual([['sad', 'It broke.']])
})

it('reads a marker written a little differently', () => {
  expect(marked('[Face: Happy] It works.')).toStrictEqual([['happy', 'It works.']])
})

it('takes out a marker with an unknown name, and ignores it', () => {
  expect(readMarkers('Well. [face:smug-ish] It works.', true)).toStrictEqual({
    text: 'Well. It works.',
    marks: [],
  })
})

it.each([
  'Use faces[face:end] to slice it.',
  'Write `[face:happy]` to smile.',
  'See [face:happy](https://example.com).',
  'A [face], a [face:], a [face: very happy one] and a [link].',
  'The type is [face:happy',
  'An array: [1, 2], and [interface:name].',
])('keeps text that only looks like a marker: %s', (text) => {
  expect(readMarkers(text, true)).toStrictEqual({ text, marks: [] })
})

it('never shows a part of a marker, or takes text back, however the text is cut as it arrives', () => {
  const raw = 'Well, [see] `[face:sad]`. [face:happy]  It works.\n[face:odd] [face:sad] It broke. ['
  const whole = readMarkers(raw, true)
  let before = ''
  for (let end = 0; end <= raw.length; end += 1) {
    const { text, marks } = readMarkers(raw.slice(0, end), false)
    expect(text.startsWith(before)).toBe(true)
    expect(whole.text.startsWith(text)).toBe(true)
    expect(whole.marks.slice(0, marks.length)).toStrictEqual(marks)
    before = text
  }
  expect(whole.text).toBe('Well, [see] `[face:sad]`. It works.\nIt broke. [')
})
