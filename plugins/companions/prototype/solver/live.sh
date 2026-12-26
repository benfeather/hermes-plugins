#!/usr/bin/env bash
# live.sh: on the drawing page, for each model and variant: the frame's times over 120 frames, then the hair and
# skirt tips' speed while the wind slider goes 1, 0, 1. The page must be running. Speeds are in cm/s.
set -euo pipefail
export AGENT_BROWSER_SESSION=${AGENT_BROWSER_SESSION:-solver-probe}
js() { agent-browser eval --stdin | python3 -c 'import json,sys; print(json.loads(sys.stdin.read()))'; }
agent-browser set viewport 1280 900 2 >/dev/null
for model in "$@"; do
  agent-browser open "http://127.0.0.1:${PORT:-19250}/?variant=A&model=$model" >/dev/null
  agent-browser wait --fn 'Object.keys(window.solver?.avatars() ?? {}).length === 2' >/dev/null
  for variant in A B; do
    agent-browser wait --fn "solver.state.variant === '$variant' && solver.frames().length === 120" >/dev/null
    js <<'JS'
(async () => {
  const { avatars, state, report, air } = solver
  const r = report()
  const lines = [`${state.model} ${state.variant}: ${r.chains} chains, ${r.along + r.across} links | frame ${r.interval.toFixed(1)} ms at x${r.speed.toFixed(2)} | CPU ${r.cpu.toFixed(2)} ms (95th ${r.cpu95.toFixed(2)}), hair and cloth ${r.motion.toFixed(2)} | GPU ${r.gpu.toFixed(2)} ms`]
  const { scene } = avatars()[state.variant].vrm
  const V = scene.position.constructor
  const tips = avatars().B.vrm.scene.userData.pieces.flatMap(({ anchor, chains }) =>
    chains.map((chain) => [scene.getObjectByName(anchor.name), scene.getObjectByName(chain.at(-1).name)]))
  const places = () => tips.map(([anchor, tip]) => anchor.worldToLocal(tip.getWorldPosition(new V())))
  const frame = () => new Promise(requestAnimationFrame)
  const speed = async (seconds) => {
    let before = places(), sum = 0, start = performance.now(), end = start
    while (end - start < seconds * 1000) {
      end = await frame()
      const now = places()
      sum += now.reduce((all, at, i) => all + at.distanceTo(before[i]), 0) / tips.length
      before = now
    }
    return ((sum * 100) / ((end - start) / 1000)).toFixed(2)
  }
  const slide = (to) => {
    const slider = document.getElementById('wind')
    slider.value = to
    slider.dispatchEvent(new Event('input'))
  }
  // Held still, or breathing and the clip move the hair too
  const avatar = avatars()[state.variant]
  const wait = (ms) => new Promise((done) => setTimeout(done, ms))
  const seen = []
  avatar.hold(true)
  for (const to of [1, 0, 1]) { slide(to); await wait(2500); seen.push(`wind ${air.strength}: ${await speed(1)}`) }
  avatar.hold(false)
  return [...lines, `   body held still, ${seen.join(' | ')}`].join('\n')
})()
JS
    agent-browser press ArrowRight >/dev/null
  done
done
