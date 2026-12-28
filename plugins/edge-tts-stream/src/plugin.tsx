import { Button, host } from '@hermes/plugin-sdk'
import type { DesktopPlugin } from '@hermes/plugin-sdk'
import { useEffect, useMemo, useState } from 'react'
import { api } from './api.ts'
import type { Api, Rest, State, Speech } from './api.ts'
import { Voices, Adjustments } from './controls.tsx'
import { styles } from './styles.ts'

function Preview({ client, speech }: { client: Api; speech: Speech }) {
  const [text, setText] = useState('Hello, this is how I sound with these settings.')
  const [audio, setAudio] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function preview() {
    setBusy(true)
    setFailed(false)
    setAudio('')
    try {
      setAudio(await client.preview(speech, text.trim()))
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <label>
        Preview text
        <input
          maxLength={250}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
          }}
        />
      </label>
      <div className="edge-actions">
        <Button
          variant="outline"
          disabled={busy || !text.trim()}
          onClick={() => {
            void preview()
          }}
        >
          {busy ? 'Generating…' : 'Preview voice'}
        </Button>
        {audio && <audio aria-label="Voice preview" autoPlay controls src={audio} />}
      </div>
      {failed && <p role="alert">Preview failed. Check the voice ID and connection.</p>}
      <small>Preview sends this sample to Microsoft Edge without saving your settings.</small>
    </section>
  )
}

function Editor({ client, initial }: { client: Api; initial: State }) {
  const [speech, setSpeech] = useState(initial.settings)
  const [saved, setSaved] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  function change(key: keyof Speech, value: string) {
    setSpeech((previous) => ({ ...previous, [key]: value }))
    setStatus('')
  }
  async function save() {
    setBusy(true)
    try {
      const result = await client.save(speech)
      setSpeech(result.settings)
      setSaved(result)
      setStatus('Settings saved.')
    } catch {
      setStatus('Could not save settings. Check the values or reload this page.')
    } finally {
      setBusy(false)
    }
  }
  const { locked } = saved
  const dirty = JSON.stringify(saved.settings) !== JSON.stringify(speech)
  return (
    <>
      {locked.length > 0 && <small>Managed settings are read-only for this profile.</small>}
      <fieldset disabled={busy}>
        <Voices client={client} speech={speech} change={change} locked={locked} />
        <Adjustments speech={speech} change={change} locked={locked} />
      </fieldset>
      <Preview client={client} speech={speech} />
      <div className="edge-actions">
        <Button
          disabled={!dirty || busy || !speech.voice.trim()}
          onClick={() => {
            void save()
          }}
        >
          {busy ? 'Saving…' : 'Save settings'}
        </Button>
        <Button
          variant="ghost"
          disabled={!dirty || busy}
          onClick={() => {
            setSpeech(saved.settings)
            setStatus('')
          }}
        >
          Discard
        </Button>
        <span role="status">{status}</span>
      </div>
    </>
  )
}

function Profile({ rest, profile }: { rest: Rest; profile: string }) {
  const client = useMemo(() => api(rest, profile), [rest, profile])
  const [data, setData] = useState<State>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    async function load() {
      try {
        const value = await client.read()
        if (active) setData(value)
      } catch {
        if (active) setFailed(true)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [client])
  if (failed)
    return (
      <p role="alert">
        Could not load settings. Check that Edge TTS Stream is enabled for this profile.
      </p>
    )
  return data ? <Editor client={client} initial={data} /> : <p>Loading settings…</p>
}

function profileNames(value: unknown): string[] {
  if (
    value === null ||
    typeof value !== 'object' ||
    !('profiles' in value) ||
    !Array.isArray(value.profiles)
  )
    return []
  return value.profiles.flatMap((p: unknown) =>
    p !== null && typeof p === 'object' && 'name' in p && typeof p.name === 'string'
      ? [p.name]
      : [],
  )
}

function Page({ rest }: { rest: Rest }) {
  const [profiles, setProfiles] = useState<string[]>()
  const [selection, setSelection] = useState('')
  useEffect(() => {
    async function load() {
      try {
        setProfiles(profileNames(await host.profiles.list()))
      } catch {
        setProfiles([])
      }
    }
    void load()
  }, [])
  if (!profiles) return <p>Loading profiles…</p>
  const profile = selection || profiles[0]
  if (profile === undefined) return <p role="alert">Could not load Hermes profiles.</p>
  return (
    <div className="edge-settings">
      <style>{styles}</style>
      <label>
        Agent profile
        <select
          value={profile}
          onChange={(e) => {
            setSelection(e.target.value)
          }}
        >
          {profiles.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <Profile key={profile} rest={rest} profile={profile} />
    </div>
  )
}

const plugin: DesktopPlugin = {
  id: 'edge-tts-stream',
  name: 'Edge TTS Stream',
  defaultEnabled: true,
  register(ctx) {
    ctx.registerSettingsPage?.({
      id: 'speech',
      title: 'Edge TTS Stream',
      icon: 'unmute',
      render: () => <Page rest={ctx.rest} />,
    })
  },
}
export default plugin
