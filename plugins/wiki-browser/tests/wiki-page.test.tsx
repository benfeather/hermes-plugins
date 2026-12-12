// @vitest-environment happy-dom
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { WikiPage } from '../src/wiki-page.tsx'
import { fakeWiki } from './support/fake-wiki.ts'

const vault = {
  'index.md': '---\ntitle: Home\n---\nWelcome. See [[Plan]] and [the docs](https://example.com).',
  'projects/Plan.md': 'The plan. Back to [[index]], or [[Missing]]. ![A diagram](plan.png)',
  'projects/deep/Topic.md': 'A topic.',
}

const files = (): Promise<HTMLElement> => screen.findByRole('navigation', { name: 'Wiki files' })
const note = (): Promise<HTMLElement> => screen.findByTestId('markdown')

const pending = (): Promise<unknown> => Promise.withResolvers<unknown>().promise

describe(WikiPage, () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens on a top bar titled Wiki, with its refresh button', () => {
    render(<WikiPage rest={fakeWiki(vault).rest} />)
    const bar = within(screen.getByRole('banner'))
    expect(bar.getByRole('heading', { level: 1 }).textContent).toBe('Wiki')
    expect(bar.getByRole('button', { name: 'Refresh' })).toBeInstanceOf(HTMLElement)
  })

  it('comes up in its final layout while the vault loads, with no status line', () => {
    render(<WikiPage rest={pending} />)
    expect(screen.getByRole('banner')).toBeInstanceOf(HTMLElement)
    expect(screen.getByRole('navigation', { name: 'Wiki files' })).toBeInstanceOf(HTMLElement)
    expect(screen.getByRole('region', { name: 'Wiki note' })).toBeInstanceOf(HTMLElement)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('shows placeholders only once the vault is slow to load', () => {
    vi.useFakeTimers()
    render(<WikiPage rest={pending} />)
    const sidebar = screen.getByRole('navigation', { name: 'Wiki files' })
    const detail = screen.getByRole('region', { name: 'Wiki note' })
    expect(document.querySelector('[aria-busy=true]')).toBeNull()
    act(() => {
      vi.runAllTimers()
    })
    expect(sidebar.querySelector('[aria-busy=true]')).toBeInstanceOf(HTMLElement)
    expect(detail.querySelector('[aria-busy=true]')).toBeInstanceOf(HTMLElement)
  })

  it('keeps the note placeholders up from a slow listing through its first note', async () => {
    vi.useFakeTimers()
    const wiki = fakeWiki(vault)
    const listing = Promise.withResolvers<unknown>()
    wiki.delays.set('index.md', pending())
    render(<WikiPage rest={(path) => (path === '/files' ? listing.promise : wiki.rest(path))} />)
    act(() => {
      vi.runAllTimers()
    })
    vi.useRealTimers()
    const detail = screen.getByRole('region', { name: 'Wiki note' })
    await act(async () => {
      listing.resolve(await wiki.rest('/files'))
    })
    expect(within(await files()).getByRole('button', { name: 'index.md' })).toBeInstanceOf(
      HTMLElement,
    )
    expect(detail.querySelector('[aria-busy=true]')).toBeInstanceOf(HTMLElement)
  })

  it("opens the vault's index first, without its frontmatter", async () => {
    render(<WikiPage rest={fakeWiki(vault).rest} />)
    expect((await note()).textContent).toMatch(/^Welcome\./u)
  })

  it('opens a note from the file list, and the notes its wikilinks name', async () => {
    const user = userEvent.setup()
    render(<WikiPage rest={fakeWiki(vault).rest} />)
    await user.click(await within(await files()).findByRole('button', { name: 'projects/' }))
    await user.click(within(await files()).getByRole('button', { name: 'Plan.md' }))
    expect((await note()).textContent).toMatch(/^The plan\./u)
    await user.click(within(await note()).getByRole('button', { name: 'index' }))
    expect((await note()).textContent).toMatch(/^Welcome\./u)
    await user.click(within(await note()).getByRole('button', { name: 'Plan' }))
    const plan = within(await files()).getByRole('button', { name: 'Plan.md' })
    expect(plan.getAttribute('aria-current')).toBe('true')
  })

  // A narrow page shows the list first, then the note opened from it, with a way back
  it('offers a way back to the list only once a note is opened, keeping that note', async () => {
    const user = userEvent.setup()
    render(<WikiPage rest={fakeWiki(vault).rest} />)
    expect((await note()).textContent).toMatch(/^Welcome\./u)
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    await user.click(await within(await files()).findByRole('button', { name: 'projects/' }))
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    await user.click(within(await files()).getByRole('button', { name: 'Plan.md' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    expect((await note()).textContent).toMatch(/^The plan\./u)
    expect(within(await files()).getByRole('button', { name: 'Plan.md' })).toBeInstanceOf(
      HTMLElement,
    )
  })

  it('leaves the folder for its parent', async () => {
    const user = userEvent.setup()
    render(<WikiPage rest={fakeWiki(vault).rest} />)
    await user.click(await within(await files()).findByRole('button', { name: 'projects/' }))
    await user.click(within(await files()).getByRole('button', { name: 'deep/' }))
    await user.click(within(await files()).getByRole('button', { name: '↑ Parent folder' }))
    expect(within(await files()).getByRole('button', { name: 'deep/' })).toBeInstanceOf(HTMLElement)
  })

  it('finds notes in every folder by search, and says when none match', async () => {
    const user = userEvent.setup()
    render(<WikiPage rest={fakeWiki(vault).rest} />)
    const search = await within(await files()).findByRole('searchbox', { name: 'Find a wiki file' })
    await user.type(search, 'topic')
    expect(
      within(await files()).getByRole('button', { name: 'projects/deep/Topic.md' }),
    ).toBeInstanceOf(HTMLElement)
    await user.type(search, 'zzz')
    expect(within(await files()).getByText('No files found.')).toBeInstanceOf(HTMLElement)
  })

  it('opens web links in a new tab, and shows unresolved links and images as text', async () => {
    const user = userEvent.setup()
    render(<WikiPage rest={fakeWiki(vault).rest} />)
    const link = within(await note()).getByRole('link', { name: 'the docs' })
    expect(link).toHaveProperty('target', '_blank')
    await user.click(within(await note()).getByRole('button', { name: 'Plan' }))
    const plan = await screen.findByText(/^The plan\./u)
    expect(within(plan).queryByRole('button', { name: 'Missing' })).toBeNull()
    expect(within(plan).getByText('A diagram')).toBeInstanceOf(HTMLElement)
    expect(within(plan).queryByRole('img')).toBeNull()
  })

  it('shows the latest notes on refresh, keeping the open note', async () => {
    const user = userEvent.setup()
    const wiki = fakeWiki(vault)
    render(<WikiPage rest={wiki.rest} />)
    await user.click(await within(await note()).findByRole('button', { name: 'Plan' }))
    expect((await note()).textContent).toMatch(/^The plan\./u)
    wiki.notes.set('projects/Plan.md', 'The new plan.')
    wiki.notes.set('projects/Later.md', 'Later.')
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await within(await files()).findByRole('button', { name: 'Later.md' })).toBeInstanceOf(
      HTMLElement,
    )
    expect((await note()).textContent).toBe('The new plan.')
  })

  it('keeps the listing, the note and the search on screen while a refresh loads', async () => {
    const user = userEvent.setup()
    const wiki = fakeWiki(vault)
    let held: Promise<unknown> | undefined
    const rest = async (path: string): Promise<unknown> => {
      await held
      return wiki.rest(path)
    }
    render(<WikiPage rest={rest} />)
    expect((await note()).textContent).toMatch(/^Welcome\./u)
    const search = await within(await files()).findByRole('searchbox', { name: 'Find a wiki file' })
    await user.type(search, 'plan')
    const { promise, resolve } = Promise.withResolvers<undefined>()
    held = promise
    wiki.notes.set('projects/Planning.md', 'More plans.')
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(screen.getByRole('searchbox', { name: 'Find a wiki file' })).toBe(search)
    expect(search).toHaveProperty('value', 'plan')
    expect(within(await files()).getByRole('button', { name: 'projects/Plan.md' })).toBeInstanceOf(
      HTMLElement,
    )
    expect((await note()).textContent).toMatch(/^Welcome\./u)
    expect(document.querySelector('[aria-busy=true]')).toBeNull()
    await act(async () => {
      resolve(undefined)
      await promise
    })
    expect(
      await within(await files()).findByRole('button', { name: 'projects/Planning.md' }),
    ).toBeInstanceOf(HTMLElement)
    expect(screen.getByRole('searchbox', { name: 'Find a wiki file' })).toBe(search)
    expect(search).toHaveProperty('value', 'plan')
  })

  it("says why the vault or a note can't be read", async () => {
    const { unmount } = render(<WikiPage rest={fakeWiki({ 'index.md': 1 }).rest} />)
    expect((await screen.findByRole('alert')).textContent).toBe('The wiki sent a malformed note.')
    unmount()
    render(<WikiPage rest={() => Promise.reject(new Error('Offline'))} />)
    expect((await screen.findByRole('alert')).textContent).toBe('Offline')
  })

  it('falls back to a general message for an error with none', async () => {
    // oxlint-disable-next-line typescript/prefer-promise-reject-errors -- a backend may reject with anything
    render(<WikiPage rest={() => Promise.reject('down')} />)
    expect((await screen.findByRole('alert')).textContent).toBe('The wiki could not be loaded.')
  })

  it('says when the vault has no notes', async () => {
    render(<WikiPage rest={fakeWiki({}).rest} />)
    expect(
      await screen.findByText('There are no committed Markdown files in this vault yet.'),
    ).toBeInstanceOf(HTMLElement)
  })

  it('explains how to set the wiki up when there is none, then lists it on refresh', async () => {
    const user = userEvent.setup()
    const setup = {
      title: 'No wiki found',
      path: '/root/wiki',
      steps: [
        { text: 'Clone your wiki there:', command: 'git clone <url> /root/wiki' },
        { text: 'Or set WIKI_PATH.' },
      ],
    }
    const wiki = fakeWiki(vault)
    let listing: unknown = { setup }
    render(
      <WikiPage
        rest={(path) => (path === '/files' ? Promise.resolve(listing) : wiki.rest(path))}
      />,
    )
    const notice = await screen.findByRole('region', { name: 'No wiki found' })
    expect(within(notice).getByText('/root/wiki')).toBeInstanceOf(HTMLElement)
    expect(within(notice).getByText('git clone <url> /root/wiki')).toBeInstanceOf(HTMLElement)
    expect(within(notice).getByText('Or set WIKI_PATH.')).toBeInstanceOf(HTMLElement)
    expect(screen.queryByRole('alert')).toBeNull()
    listing = await wiki.rest('/files')
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect((await note()).textContent).toMatch(/^Welcome\./u)
  })

  it('shows the first note when the vault has no index', async () => {
    render(<WikiPage rest={fakeWiki({ 'b.md': 'B', 'a.md': 'A' }).rest} />)
    expect((await note()).textContent).toBe('A')
  })

  it('shows the note last opened when an earlier one answers late', async () => {
    const user = userEvent.setup()
    const wiki = fakeWiki(vault)
    const { promise: slow, resolve: release } = Promise.withResolvers<undefined>()
    wiki.delays.set('index.md', slow)
    render(<WikiPage rest={wiki.rest} />)
    expect(within(await files()).getByRole('button', { name: 'index.md' })).toBeInstanceOf(
      HTMLElement,
    )
    expect(screen.queryByRole('status')).toBeNull()
    await user.click(within(await files()).getByRole('button', { name: 'projects/' }))
    await user.click(within(await files()).getByRole('button', { name: 'Plan.md' }))
    expect((await note()).textContent).toMatch(/^The plan\./u)
    release(undefined)
    await slow
    expect((await note()).textContent).toMatch(/^The plan\./u)
  })

  it('downloads the open note as Markdown, under its file name', async () => {
    const saved: string[] = []
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:note')
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined)
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function save(
      this: HTMLAnchorElement,
    ) {
      saved.push(this.download)
    })
    render(<WikiPage rest={fakeWiki(vault).rest} />)
    const download = await screen.findByRole('button', { name: 'Download Markdown' })
    vi.useFakeTimers()
    fireEvent.click(download)
    vi.runAllTimers()
    vi.useRealTimers()
    expect(saved).toStrictEqual(['index.md'])
    expect(revoke).toHaveBeenCalledWith('blob:note')
    vi.restoreAllMocks()
  })
})
