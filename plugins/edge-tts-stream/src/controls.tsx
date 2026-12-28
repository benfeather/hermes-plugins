import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import type { Api, Speech, Voice } from './api.ts'

export interface Controls {
  speech: Speech
  locked: readonly string[]
  change: (key: keyof Speech, value: string) => void
}
const names = new Intl.DisplayNames(undefined, { type: 'language' })
function locale(id: string): string {
  const [language, region] = id.split('-')
  return language + '-' + region
}
function label(id: string): string {
  try {
    return names.of(id) ?? id
  } catch {
    return id
  }
}
function catalog(voices: Voice[], language: string, filter: string) {
  const languages = [...new Set(voices.map((v) => v.language))].toSorted((a, b) =>
    label(a).localeCompare(label(b)),
  )
  const matches = voices.filter(
    (v) =>
      (!language || language === v.language) &&
      (v.id + ' ' + v.gender + ' ' + label(v.language))
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  )
  return { languages, matches }
}
function VoicePicker({ speech, change, voices }: Controls & { voices: Voice[] }) {
  const [filter, setFilter] = useState('')
  const [language, setLanguage] = useState(locale(speech.voice))
  const { languages, matches } = catalog(voices, language, filter)
  return (
    <>
      <div className="edge-pair">
        <label>
          Language
          <select
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value)
              setFilter('')
            }}
          >
            <option value="">All languages</option>
            {languages.map((id) => (
              <option key={id} value={id}>
                {label(id)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Search voices
          <input
            type="search"
            placeholder="Name or locale"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
            }}
          />
        </label>
      </div>
      <label>
        Voice
        <select
          value={speech.voice}
          onChange={(e) => {
            change('voice', e.target.value)
          }}
        >
          {!matches.some((v) => v.id === speech.voice) && (
            <option value={speech.voice}>{speech.voice} (selected)</option>
          )}
          {matches.map((v) => (
            <option key={v.id} value={v.id}>
              {v.id} · {v.gender}
            </option>
          ))}
        </select>
      </label>
      {matches.length === 0 && <small>No matching voices. Try another language or search.</small>}
    </>
  )
}

/**
 * Select a catalog voice or enter its ID when the catalog is unavailable.
 * @param props - Current settings and their profile's client.
 * @returns The voice controls.
 */
export function Voices(props: Controls & { client: Api }): ReactElement {
  const [voices, setVoices] = useState<Voice[]>()
  const fixed = props.locked.includes('voice')
  useEffect(() => {
    let active = true
    async function load() {
      try {
        const data = await props.client.voices()
        if (active) setVoices(data)
      } catch {
        if (active) setVoices([])
      }
    }
    if (!fixed) void load()
    return () => {
      active = false
    }
  }, [props.client, fixed])
  if (fixed)
    return (
      <label>
        Voice · Managed
        <input value={props.speech.voice} disabled />
      </label>
    )
  if (!voices) return <p>Loading voices…</p>
  if (voices.length === 0)
    return (
      <label>
        Voice ID
        <input
          value={props.speech.voice}
          onChange={(e) => {
            props.change('voice', e.target.value)
          }}
        />
        <small>Voice catalog unavailable. Enter an Edge voice ID.</small>
      </label>
    )
  return <VoicePicker {...props} voices={voices} />
}

const sliders = [
  { key: 'rate', name: 'Speed', min: -50, max: 100, unit: '%' },
  { key: 'pitch', name: 'Pitch', min: -50, max: 50, unit: 'Hz' },
  { key: 'volume', name: 'Volume', min: -100, max: 100, unit: '%' },
] as const

/**
 * Edit signed Edge adjustments and the attachment format.
 * @param props - Current settings and managed fields.
 * @returns The adjustment controls.
 */
export function Adjustments({ speech, change, locked }: Controls): ReactElement {
  return (
    <>
      {sliders.map(({ key, name, min, max, unit }) => (
        <label key={key}>
          <span>
            {name}
            {locked.includes(key) && ' · Managed'}
            <output>{speech[key]}</output>
          </span>
          <input
            type="range"
            aria-label={name}
            aria-valuetext={speech[key]}
            min={min}
            max={max}
            disabled={locked.includes(key)}
            value={Number(speech[key].replace(unit, ''))}
            onChange={(e) => {
              change(key, (e.target.valueAsNumber >= 0 ? '+' : '') + e.target.value + unit)
            }}
          />
        </label>
      ))}
      <label>
        File format{locked.includes('output_format') && ' · Managed'}
        <select
          value={speech.output_format}
          disabled={locked.includes('output_format')}
          onChange={(e) => {
            change('output_format', e.target.value)
          }}
        >
          <option value="auto">Auto</option>
          <option value="mp3">MP3</option>
          <option value="ogg">Ogg / Opus</option>
          <option value="wav">WAV</option>
        </select>
      </label>
      <small>
        Auto uses MP3 for files and Ogg/Opus for Discord and other voice messages. Live playback
        always uses PCM.
      </small>
    </>
  )
}
