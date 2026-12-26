// PROTOTYPE, never merged. Serves the page, and Ben's models straight from his own checkout.
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

import page from './index.html'

const MODELS = process.env['MODELS'] ?? '/Users/ben/Developer/hermes-plugins/assets/kokorai/models'
const CLIPS = join(import.meta.dir, '../../dashboard/defaults/clips')

const names = async (folder: string, ending: string): Promise<string[]> =>
  (await readdir(folder)).filter((name) => name.endsWith(ending)).toSorted()

// Only a file its folder lists is served, so no path reaches outside
async function send(folder: string, ending: string, name: string): Promise<Response> {
  if (!(await names(folder, ending)).includes(name)) return new Response('No such file', { status: 404 })
  return new Response(Bun.file(join(folder, name)), { headers: { 'Cache-Control': 'no-store' } })
}

const server = Bun.serve({
  // This machine only: the models are licensed
  hostname: '127.0.0.1',
  port: Number(process.env['PORT'] ?? 19250),
  development: { hmr: false },
  routes: {
    '/': page,
    '/files': async () =>
      Response.json({ models: await names(MODELS, '.vrm'), clips: await names(CLIPS, '.vrma') }),
    '/models/:name': (request) => send(MODELS, '.vrm', request.params.name),
    '/clips/:name': (request) => send(CLIPS, '.vrma', request.params.name),
  },
})
console.log(`Solver prototype: ${server.url}?variant=A`)
