import type { GatewayEvent } from '@hermes/plugin-sdk'
import { expect, it } from 'vitest'

import { createMarkerStream, withoutMarkers } from '../src/speech/marker-stream.ts'

const delta = (text: string): GatewayEvent => ({ type: 'message.delta', payload: { text } })

function heard(events: readonly GatewayEvent[]): unknown {
  const stream = createMarkerStream()
  const out = events.flatMap((event) => stream.read(event))
  return {
    events: out.map(({ event }) => [event.type, event.payload?.['text']]),
    marks: out.at(-1)?.marks,
  }
}

it('holds back a marker that is split across events, and what may be the start of one', () => {
  expect(
    heard([delta('\n\n'), delta('Hi. [fa'), delta('ce:ha'), delta('ppy] '), delta('Yes [')]),
  ).toStrictEqual({
    events: [
      ['message.delta', 'Hi. '],
      ['message.delta', 'Yes '],
    ],
    marks: [{ at: 4, emotion: 'happy' }],
  })
})

it.each(['message.interim', 'message.complete', 'tool.start'])(
  'gives what it held back before %s ends the text',
  (type) => {
    expect(heard([delta('[face:sad] See ['), { type, payload: { tool_id: '1' } }])).toStrictEqual({
      events: [
        ['message.delta', 'See '],
        ['message.delta', '['],
        [type, undefined],
      ],
      marks: [{ at: 0, emotion: 'sad' }],
    })
  },
)

it('drops the start of a marker that an interruption cuts off, and keeps the text before it', () => {
  const interrupted = { type: 'message.complete', payload: { status: 'interrupted' } }
  expect(heard([delta('[face:sad] Good. [face:ha'), interrupted])).toStrictEqual({
    events: [
      ['message.delta', 'Good. '],
      ['message.complete', undefined],
    ],
    marks: [{ at: 0, emotion: 'sad' }],
  })
})

it('reads the markers of a text that arrives whole', () => {
  expect(
    heard([{ type: 'message.complete', payload: { text: 'Hi. [face:sad] No.' } }]),
  ).toStrictEqual({
    events: [['message.complete', 'Hi. No.']],
    marks: [{ at: 4, emotion: 'sad' }],
  })
})

it('starts afresh with each turn, whatever the last one left', () => {
  expect(heard([delta('Hi [face:'), { type: 'message.start' }, delta('happy] Yes')])).toStrictEqual(
    {
      events: [
        ['message.delta', 'Hi '],
        ['message.start', undefined],
        ['message.delta', 'happy] Yes'],
      ],
      marks: [],
    },
  )
})

it('takes the markers out of what the agent said alone', () => {
  const user = { role: 'user', text: 'Say [face:happy] to me.' } as const
  const plain = { role: 'agent', text: 'No.' } as const
  const entries = withoutMarkers([user, plain, { role: 'agent', text: '[face:happy] Yes.' }])
  expect(entries).toStrictEqual([user, plain, { role: 'agent', text: 'Yes.' }])
  expect(entries[1]).toBe(plain)
})

it('holds back a gesture marker that is split across events, whatever it names', () => {
  expect(
    heard([delta('Hi. [ges'), delta('ture:sha'), delta('ke-head'), delta('] '), delta('No [')]),
  ).toStrictEqual({
    events: [
      ['message.delta', 'Hi. '],
      ['message.delta', 'No '],
    ],
    marks: [{ at: 4, gesture: 'shake-head' }],
  })
})
