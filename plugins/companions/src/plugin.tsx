import { host, ROUTES_AREA, SIDEBAR_NAV_AREA, useSurfaceDictation } from '@hermes/plugin-sdk'
import type { DesktopPlugin, GatewayEvent, PluginContext } from '@hermes/plugin-sdk'
import { useEffect, useRef, useState } from 'react'

import { backend, bytesOf } from './doors.ts'
import { draw } from './model.ts'
import { Player } from './speech.ts'

const TEXT =
  'This is the first sentence of a spoken reply. Here comes a second sentence, which is a little longer than the first. And the third one ends it.'
const VOICES = ['en-US-AriaNeural', 'en-GB-RyanNeural']
interface Made {
  readonly stored: string
  readonly profile: string
}

function Page({ ctx }: { readonly ctx: PluginContext }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [log, setLog] = useState<Record<string, string>>({})
  const [profile, setProfile] = useState('default')
  const [companion, setCompanion] = useState(true)
  const [text, setText] = useState('hello, a long reply please')
  const [reply, setReply] = useState('')
  const [events, setEvents] = useState<readonly string[]>([])
  const live = useRef('')
  const made = useRef<Made>({ stored: '', profile: '' })
  const say = (key: string, value: string) => setLog((old) => ({ ...old, [key]: value }))
  const run = (key: string, task: () => Promise<string>) => async () => {
    say(key, 'running…')
    try {
      say(key, await task())
    } catch (error) {
      say(key, `FAILED: ${String(error)}`)
    }
  }

  useEffect(
    () =>
      host.onEvent('*', (event: GatewayEvent) => {
        if (event.session_id !== live.current || live.current === '') return
        const payload = event.payload ?? {}
        if (event.type === 'message.delta') setReply((old) => old + String(payload['text'] ?? ''))
        if (event.type === 'message.start') setReply('')
        if (event.type === 'message.complete')
          say('final', JSON.stringify(payload['text']) + ` status=${String(payload['status'])}`)
        const note = event.type.startsWith('tool.')
          ? `${event.type}:${String(payload['name'])}`
          : event.type
        setEvents((old) =>
          old.at(-1)?.startsWith(note)
            ? [...old.slice(0, -1), `${note} ×${Number(old.at(-1)?.split('×')[1] ?? 1) + 1}`]
            : [...old, note],
        )
      }),
    [],
  )

  const dictation = useSurfaceDictation({
    focusInput: () => undefined,
    onTranscript: (heard) => say('dictation', `SDK dictation heard: ${heard}`),
    owner: { connectionId: null, profile },
  })

  const fetchModel = async () => {
    const start = performance.now()
    const { response, how } = await backend('/model')
    const data = await response.arrayBuffer()
    const got = performance.now()
    const drawn = await draw(canvas.current!, data)
    return `own fetch, ${how}: ${(data.byteLength / 1e6).toFixed(1)} MB in ${Math.round(got - start)} ms, drawn after ${Math.round(performance.now() - got)} ms. ${drawn}`
  }
  const restModel = async () => {
    const start = performance.now()
    const size = 4 * 1024 * 1024
    const parts: Uint8Array<ArrayBuffer>[] = []
    let total = Infinity
    for (let at = 0; at < total; at += size) {
      const part = (await ctx.rest(`/model-chunk?offset=${at}&size=${size}&profile=default`)) as {
        total: number
        b64: string
      }
      total = part.total
      parts.push(bytesOf(part.b64))
    }
    const data = await new Blob(parts).arrayBuffer()
    const got = performance.now()
    const drawn = await draw(canvas.current!, data)
    return `ctx.rest, base64 in ${parts.length} JSON parts: ${(data.byteLength / 1e6).toFixed(1)} MB in ${Math.round(got - start)} ms. ${drawn}`
  }
  const directRest = async () =>
    `ctx.rest on the binary route gave ${typeof (await ctx.rest('/model?profile=default'))}`

  const speechPath = (voice: string) =>
    `text=${encodeURIComponent(TEXT)}&voice=${voice}&companion=${profile}`
  const speakFetch = async (voice: string, scope = '') => {
    const player = new Player()
    const { response } = await backend(`/speak?${speechPath(voice)}${scope && `&profile=${scope}`}`)
    const rate = Number(response.headers.get('X-Sample-Rate'))
    const reader = response.body!.getReader()
    for (let read = await reader.read(); !read.done; read = await reader.read())
      player.push(read.value as Uint8Array<ArrayBuffer>, rate)
    return `${voice}: ${player.report()}`
  }
  const speakSocket = async (voice: string) => {
    const player = new Player()
    return await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        close()
        reject(new Error('no frame in 15 s'))
      }, 15000)
      const close = ctx.socket(`/speak-socket?${speechPath(voice)}`, (data) => {
        const frame = data as { rate: number; b64: string; end?: boolean }
        if (frame.end !== true) return player.push(bytesOf(frame.b64), frame.rate)
        clearTimeout(timer)
        close()
        resolve(`ctx.socket ${voice}: ${player.report()}`)
      })
    })
  }

  const create = async () => {
    const out = (await host.request('session.create', {
      profile,
      title: `Spike ${companion ? 'companion' : 'normal'} ${new Date().toISOString().slice(11, 19)}`,
    })) as { session_id: string; stored_session_id: string }
    live.current = out.session_id
    made.current = { stored: out.stored_session_id, profile }
    if (companion)
      await ctx.rest('/session?profile=default', {
        method: 'POST',
        body: { id: out.stored_session_id, profile },
      })
    ctx.storage.set('last', made.current)
    setEvents([])
    return `live ${out.session_id}, stored ${out.stored_session_id}, profile ${profile}, ${companion ? 'recorded as a companion session' : 'a normal session'}`
  }
  const send = async () =>
    JSON.stringify(await host.request('prompt.submit', { session_id: live.current, text }))
  const interrupt = async () =>
    JSON.stringify(await host.request('session.interrupt', { session_id: live.current }))
  const resume = async () => {
    made.current = ctx.storage.get('last', made.current) as Made
    const out = (await host.request('session.resume', {
      session_id: made.current.stored,
      profile: made.current.profile,
    })) as { session_id: string; messages: Record<string, unknown>[] }
    live.current = out.session_id
    setProfile(made.current.profile)
    return `live ${out.session_id}, ${out.messages.length} messages: ${out.messages.map((m) => `${String(m['role'])}: ${JSON.stringify(m['text'] ?? m['content'] ?? Object.keys(m)).slice(0, 60)}`).join(' | ')}`
  }
  const stored = async () =>
    JSON.stringify(
      await ctx.rest(
        `/stored?id=${made.current.stored}&of=${made.current.profile}&profile=default`,
      ),
      null,
      1,
    )

  const record = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const recorder = new MediaRecorder(stream)
    const parts: Blob[] = []
    recorder.ondataavailable = (event) => parts.push(event.data)
    const stopped = new Promise((resolve) => (recorder.onstop = resolve))
    recorder.start()
    await new Promise((resolve) => setTimeout(resolve, 5000))
    recorder.stop()
    await stopped
    stream.getTracks().forEach((track) => track.stop())
    const clip = new Blob(parts, { type: recorder.mimeType })
    const start = performance.now()
    const out = await ctx.rest(`/transcribe?companion=${profile}&profile=default`, {
      method: 'POST',
      timeoutMs: 120000,
      upload: { filename: 'clip.webm', contentType: 'audio/webm', bytes: await clip.arrayBuffer() },
    })
    return `${recorder.mimeType}, ${clip.size} bytes, ${Math.round(performance.now() - start)} ms: ${JSON.stringify(out)}`
  }

  const upload = async (path: string, megabytes: number, door: 'rest' | 'fetch') => {
    const picked = file.current?.files?.[0]
    const bytes = picked ? await picked.arrayBuffer() : new ArrayBuffer(megabytes * 1024 * 1024)
    const start = performance.now()
    let out: unknown
    if (door === 'rest')
      out = await ctx.rest(`${path}?profile=default`, {
        method: 'POST',
        timeoutMs: 120000,
        upload: { filename: 'model.vrm', bytes },
      })
    else {
      const form = new FormData()
      form.append('file', new Blob([bytes]), 'model.vrm')
      out = await (
        await backend(`${path}?profile=default`, { method: 'POST', body: form })
      ).response.json()
    }
    return `${door} ${path}: sent ${bytes.byteLength} bytes in ${Math.round(performance.now() - start)} ms: ${JSON.stringify(out)}`
  }

  const button = (key: string, label: string, task: () => Promise<string>) => (
    <button
      key={key}
      id={`spike-${key}`}
      type="button"
      onClick={run(key, task)}
      style={{ border: '1px solid', padding: '2px 8px', margin: 2 }}
    >
      {label}
    </button>
  )
  const lines = (...keys: string[]) =>
    keys.map(
      (key) =>
        log[key] !== undefined && (
          <pre key={key} id={`out-${key}`} style={{ whiteSpace: 'pre-wrap', fontSize: 11 }}>
            {key}: {log[key]}
          </pre>
        ),
    )

  return (
    <div id="spike" style={{ height: '100%', overflow: 'auto', padding: 12, fontSize: 13 }}>
      <label>
        Profile{' '}
        <select id="spike-profile" value={profile} onChange={(e) => setProfile(e.target.value)}>
          <option>default</option>
          <option>coder</option>
        </select>
      </label>
      {button('where', 'Where ctx.rest lands', async () =>
        JSON.stringify({
          unpinned: await ctx.rest('/where'),
          emptyPin: await ctx.rest('/where?profile=').catch(String),
          ownFetch: await (await backend('/where')).response.json(),
          pinnedDefault: await ctx.rest('/where?profile=default'),
          coder: await ctx.rest('/where?profile=coder'),
          focused: host.state.profile.get(),
        }),
      )}
      {lines('where')}
      <h3>1. Binary in</h3>
      {button('model', 'Load by own fetch', fetchModel)}
      {button('modelRest', 'Load by ctx.rest (base64 JSON)', restModel)}
      {button('direct', 'ctx.rest on the binary route', directRest)}
      {lines('model', 'modelRest', 'direct')}
      <canvas
        ref={canvas}
        id="spike-canvas"
        width={480}
        height={640}
        style={{ width: 240, height: 320 }}
      />
      <h3>2. Speech out</h3>
      {VOICES.map((voice, i) => button(`speak${i}`, `Fetch: ${voice}`, () => speakFetch(voice)))}
      {VOICES.map((voice, i) =>
        button(`socket${i}`, `ctx.socket: ${voice}`, () => speakSocket(voice)),
      )}
      {button('hosted', 'Fetch with ?profile=coder', () => speakFetch(VOICES[0]!, 'coder'))}
      {lines('speak0', 'speak1', 'socket0', 'socket1', 'hosted')}
      <h3>3 and 5. Chat turn, prompt section, reply hook</h3>
      <label>
        <input
          id="spike-companion"
          type="checkbox"
          checked={companion}
          onChange={(e) => setCompanion(e.target.checked)}
        />{' '}
        companion session{' '}
      </label>
      {button('create', 'New session', create)}
      <input
        id="spike-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        style={{ border: '1px solid', width: 260 }}
      />
      {button('send', 'Send', send)}
      {button('interrupt', 'Interrupt', interrupt)}
      {button('resume', 'Resume after reload', resume)}
      {button('stored', 'What Hermes stored', stored)}
      {lines('create', 'send', 'interrupt', 'resume')}
      <pre id="spike-reply" style={{ whiteSpace: 'pre-wrap', fontSize: 11 }}>
        streamed: {reply}
      </pre>
      <pre id="spike-events" style={{ whiteSpace: 'pre-wrap', fontSize: 11 }}>
        events: {events.join(', ')}
      </pre>
      {lines('final', 'stored')}
      <h3>4. Speech in</h3>
      {button('record', 'Record 5 s, transcribe by own route', record)}
      <button
        id="spike-dictate"
        type="button"
        onClick={dictation.dictate}
        style={{ border: '1px solid', padding: '2px 8px' }}
      >
        SDK dictation: {dictation.status}
      </button>
      {lines('record', 'dictation')}
      <h3>6. Upload</h3>
      <input ref={file} id="spike-file" type="file" />
      {button('upload', '40 MB by ctx.rest', () => upload('/upload', 40, 'rest'))}
      {button('uploadFetch', '40 MB by fetch', () => upload('/upload', 40, 'fetch'))}
      {button('uploadBig', '120 MB, bounded route', () => upload('/upload', 120, 'rest'))}
      {button('uploadOpen', '120 MB, plain route', () => upload('/upload-unbounded', 120, 'rest'))}
      {lines('upload', 'uploadFetch', 'uploadBig', 'uploadOpen')}
    </div>
  )
}

const plugin: DesktopPlugin = {
  id: 'companions',
  name: 'Companions spike',
  defaultEnabled: true,
  register(ctx) {
    ctx.registerMany([
      {
        id: 'page',
        area: ROUTES_AREA,
        data: { path: '/companions' },
        render: () => <Page ctx={ctx} />,
      },
      {
        id: 'nav',
        area: SIDEBAR_NAV_AREA,
        data: { path: '/companions', label: 'Companions spike', codicon: 'person' },
      },
    ])
  },
}

export default plugin
