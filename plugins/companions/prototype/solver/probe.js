// Run inside the page (probe.sh does): steps both variants faster than real time, unseen, at 60 updates a
// second, and measures their hair and skirt tips. Speeds are in cm/s, distances in cm.
(() => {
  const { avatars, air, state } = window.solver
  const STEP = 1 / 60
  const all = avatars()
  const pieces = all.B.vrm.scene.userData.pieces
  const kept = { time: air.time, strength: air.strength }
  const Vector3 = all.B.vrm.scene.position.constructor
  const round = (value) => Number(value.toFixed(2))
  const mean = (list) => list.reduce((sum, each) => sum + each, 0) / Math.max(1, list.length)
  const watcher = new Vector3(0, 1.3, 3)

  function probe(avatar) {
    const scene = avatar.vrm.scene
    const groups = {}
    for (const { kind, anchor, chains } of pieces)
      for (const chain of chains)
        (groups[kind] ??= []).push({
          anchor: scene.getObjectByName(anchor.name),
          bones: chain.map(({ name }) => scene.getObjectByName(name)),
        })
    const capsules = all.B.vrm.scene.userData.capsules.map(({ part, object, start, end, radius, endRadius }) => ({
      part, radius, endRadius, span: start.distanceTo(end),
      bone: scene.getObjectByName(object.parent.name), matrix: object.matrix,
    }))
    const tip = ({ anchor, bones }) => anchor.worldToLocal(bones.at(-1).getWorldPosition(new Vector3())).multiplyScalar(100)
    const places = () => {
      scene.updateWorldMatrix(true, true)
      return Object.fromEntries(Object.entries(groups).map(([kind, list]) => [kind, list.map(tip)]))
    }
    // How deep joints below the root lie inside the fitted body, worst first
    const depth = () => Object.fromEntries(Object.entries(groups).map(([kind, list]) => {
      const meets = kind === 'skirt' ? /hips|Leg/ : /neck|chest|spine/i
      let worst = { cm: 0, part: '-' }
      for (const { part, radius, endRadius, span, bone, matrix } of capsules) {
        if (!meets.test(part)) continue
        const inverse = matrix.clone().premultiply(bone.matrixWorld).invert()
        for (const { bones } of list) for (const joint of bones.slice(1)) {
          const at = joint.getWorldPosition(new Vector3()).applyMatrix4(inverse)
          const along = Math.min(span, Math.max(0, at.y))
          const inside = radius + (endRadius - radius) * (span ? along / span : 0) - at.distanceTo(new Vector3(0, along, 0))
          if (inside * 100 > worst.cm) worst = { cm: round(inside * 100), part }
        }
      }
      return [kind, worst]
    }))
    // Runs for some seconds and sums up the last ones
    function run(seconds, last, advance) {
      let before = places()
      let older
      const speeds = {}, jolts = {}, sums = {}, most = {}
      const steps = Math.round(seconds / STEP)
      const from = steps - Math.round(last / STEP)
      const first = before
      for (let step = 0; step < steps; step += 1) {
        advance(STEP)
        const now = places()
        for (const kind of Object.keys(now)) now[kind].forEach((at, i) => {
          if (step < from) return
          ;(speeds[kind] ??= []).push(at.distanceTo(before[kind][i]) / STEP)
          if (older) (jolts[kind] ??= []).push(at.clone().sub(before[kind][i]).sub(before[kind][i].clone().sub(older[kind][i])).length() / STEP)
          ;(sums[kind] ??= new Vector3()).add(at)
          most[kind] = Math.max(most[kind] ?? 0, at.distanceTo(first[kind][i]))
        })
        older = before
        before = now
      }
      const deep = depth()
      return Object.fromEntries(Object.keys(speeds).map((kind) => [kind, {
        speed: round(mean(speeds[kind])), fastest: round(speeds[kind].reduce((a, b) => Math.max(a, b), 0)),
        // The change of speed from one update to the next, as a share of the speed: high means jitter
        jolt: round(mean(jolts[kind]) / Math.max(0.01, mean(speeds[kind]))),
        travel: round(most[kind]), inside: `${deep[kind].cm} ${deep[kind].part}`,
        middle: sums[kind].divideScalar(speeds[kind].length),
      }]))
    }
    const alive = (delta) => avatar.update(delta, watcher)
    const still = (delta) => { air.time += delta; avatar.motion.update(delta) }
    avatar.play('idle.vrma')
    air.strength = 0
    avatar.settleTo(4, watcher)
    const result = {}
    result['idle, no wind'] = run(3, 2, alive)
    result['body still, no wind'] = run(5, 1, still)
    air.strength = 1
    result['body still, wind back'] = run(6, 5, still)
    air.strength = 0
    result['body still, wind off again'] = run(6, 1, still)
    air.strength = 1
    result['idle, wind'] = run(6, 5, alive)
    for (const clip of ['yes', 'no']) {
      avatar.play(`${clip}.vrma`)
      result[clip] = run(3, 3, alive)
    }
    const calm = result['body still, no wind'], blown = result['body still, wind back']
    for (const kind of Object.keys(calm)) {
      const push = blown[kind].middle.clone().sub(calm[kind].middle)
      blown[kind].push = push.toArray().map(round).join(' ')
    }
    for (const each of Object.values(result)) for (const kind of Object.values(each)) delete kind.middle
    return result
  }

  const lines = [`## ${state.model}`]
  const results = Object.fromEntries(Object.entries(all).map(([key, avatar]) => [key, probe(avatar)]))
  for (const [phase, kinds] of Object.entries(results.A)) for (const kind of Object.keys(kinds)) for (const key of ['A', 'B'])
    lines.push(`${phase.padEnd(27)} ${kind.padEnd(10)} ${key} ${Object.entries(results[key][phase][kind]).map(([name, value]) => `${name} ${value}`).join(' · ')}`)
  Object.assign(air, kept)
  for (const avatar of Object.values(all)) { avatar.play(state.clip); avatar.settleTo(Math.max(air.time, 3), watcher) }
  return lines.join('\n')
})()
