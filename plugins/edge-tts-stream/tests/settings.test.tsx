// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { Rest } from '../src/api.ts'
import plugin from '../src/plugin.tsx'

const settings = {
  voice: 'en-US-AriaNeural',
  rate: '+0%',
  pitch: '+0Hz',
  volume: '+0%',
  output_format: 'auto',
}
function page(rest: Rest) {
  plugin.register({
    registerSettingsPage(entry) {
      expect(entry.title).toBe('Edge TTS Stream')
      render(entry.render())
      return vi.fn<() => void>()
    },
    onDispose: vi.fn<() => void>(),
    registerMany: vi.fn<() => void>(),
    rest,
  })
}

it('keeps managed fields locked, previews drafts and saves only to the selected agent', async () => {
  const rest = vi.fn<Rest>((path, opts) => {
    if (path.startsWith('/voices'))
      return Promise.resolve([
        { id: settings.voice, language: 'en-US', gender: 'Female' },
        { id: 'en-IE-EmilyNeural', language: 'en-IE', gender: 'Female' },
      ])
    if (path.startsWith('/preview')) return Promise.resolve({ mp3: 'YWJj' })
    return Promise.resolve({
      settings: opts?.body ?? settings,
      locked: path.endsWith('default') ? ['rate', 'voice'] : [],
    })
  })
  page(rest)
  expect((await screen.findByRole('slider', { name: 'Speed' })).hasAttribute('disabled')).toBe(true)
  expect(screen.getByLabelText('Voice · Managed').hasAttribute('disabled')).toBe(true)
  fireEvent.change(screen.getByLabelText('Agent profile'), { target: { value: 'coder' } })
  fireEvent.change(await screen.findByLabelText('Language'), { target: { value: 'en-IE' } })
  fireEvent.change(screen.getByLabelText('Voice'), { target: { value: 'en-IE-EmilyNeural' } })
  fireEvent.change(screen.getByRole('slider', { name: 'Pitch' }), { target: { value: '15' } })
  fireEvent.change(screen.getByRole('slider', { name: 'Volume' }), { target: { value: '-20' } })
  fireEvent.change(screen.getByLabelText('File format'), { target: { value: 'ogg' } })
  fireEvent.click(screen.getByRole('button', { name: 'Preview voice' }))
  expect((await screen.findByLabelText('Voice preview')).getAttribute('src')).toBe(
    'data:audio/mpeg;base64,YWJj',
  )
  expect(rest).not.toHaveBeenCalledWith(
    '/settings?profile=coder',
    expect.objectContaining({ method: 'PUT' }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))
  await screen.findByText('Settings saved.')
  expect(rest).toHaveBeenCalledWith('/settings?profile=coder', {
    method: 'PUT',
    body: {
      ...settings,
      voice: 'en-IE-EmilyNeural',
      pitch: '+15Hz',
      volume: '-20%',
      output_format: 'ogg',
    },
  })
})

it('allows manual IDs when the catalog fails and reports failed saves', async () => {
  page((path, options) => {
    if (path.startsWith('/voices') || options) return Promise.reject(new Error('Unavailable'))
    return Promise.resolve({ settings, locked: [] })
  })
  fireEvent.change(await screen.findByLabelText(/Voice ID/u), {
    target: { value: 'en-IE-EmilyNeural' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))
  await waitFor(() => {
    expect(screen.getByText(/Could not save/u)).toBeDefined()
  })
})
