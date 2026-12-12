import { describe, expect, it } from 'vitest'

import { parsePeers, parseScopes, parseSummaries, parseWorkspaces } from '../src/api.ts'

describe(parseWorkspaces, () => {
  it('reads each workspace, with or without a default peer, and rejects a malformed one', () => {
    const workspaces = parseWorkspaces({
      workspaces: [
        { key: 'a', label: 'default', defaultPeer: 'sam' },
        { key: 'b', label: 'coder', defaultPeer: null },
      ],
    })
    expect(workspaces.map((w) => w.defaultPeer)).toStrictEqual(['sam', undefined])
    for (const data of [
      null,
      {},
      { workspaces: [{ key: 'a' }] },
      { workspaces: [{ label: 'a' }] },
    ]) {
      expect(() => parseWorkspaces(data)).toThrow(TypeError)
    }
  })
})

describe(parsePeers, () => {
  it("reads the peers' IDs and the next cursor, and rejects a malformed page", () => {
    expect(parsePeers({ peers: [{ id: 'sam' }], nextCursor: 'c2' })).toStrictEqual({
      items: ['sam'],
      nextCursor: 'c2',
    })
    expect(parsePeers({ peers: [], nextCursor: null }).nextCursor).toBeUndefined()
    for (const data of [{ peers: 'sam' }, { peers: [{ name: 'sam' }] }]) {
      expect(() => parsePeers(data)).toThrow(TypeError)
    }
  })
})

describe(parseScopes, () => {
  it("reads the scopes' names, and rejects a malformed one", () => {
    expect(parseScopes({ scopes: ['sam-laptop'] })).toStrictEqual(['sam-laptop'])
    expect(() => parseScopes({ scopes: [{ name: 'sam-laptop' }] })).toThrow(TypeError)
  })
})

describe(parseSummaries, () => {
  it("reads each session's short summary, none while Honcho has written none", () => {
    const summaries = parseSummaries({
      summaries: [
        { id: 'a', short: 'Planned a trip.' },
        { id: 'b', short: null },
      ],
    })
    expect([...summaries]).toStrictEqual([
      ['a', 'Planned a trip.'],
      ['b', undefined],
    ])
    expect(() => parseSummaries({ summaries: [{ short: 'x' }] })).toThrow(TypeError)
  })
})
