// Run inside the page: tries settings for one kind of piece in variant B, against variant A.
((kind, candidates) => {
  const { avatars, air } = window.solver
  const all = avatars(), STEP = 1 / 60
  const { cloth, pieces, tuneCloth, WIND } = all.B.vrm.scene.userData
  const Vector3 = all.B.vrm.scene.position.constructor, watcher = new Vector3(0, 1.3, 3)
  const mine = pieces.map((piece, i) => ({ piece, i })).filter(({ piece }) => piece.kind === kind)
  const measure = (avatar) => {
    const scene = avatar.vrm.scene
    const tips = mine.flatMap(({ piece }) => piece.chains.map((chain) => [scene.getObjectByName(piece.anchor.name), scene.getObjectByName(chain.at(-1).name)]))
    const places = () => { scene.updateWorldMatrix(true, true); return tips.map(([anchor, tip]) => anchor.worldToLocal(tip.getWorldPosition(new Vector3())).multiplyScalar(100)) }
    const run = (seconds, advance) => {
      let before = places(), older, speed = 0, jolt = 0, most = 0; const first = before, middle = new Vector3(), n = Math.round(seconds / STEP)
      for (let s = 0; s < n; s++) { advance(); const now = places(); now.forEach((at, i) => {
        const v = at.clone().sub(before[i]); speed += v.length(); if (older) jolt += v.sub(before[i].clone().sub(older[i])).length()
        most = Math.max(most, at.distanceTo(first[i])); middle.add(at) }); older = before; before = now }
      const count = n * tips.length
      return { speed: speed / count / STEP, jolt: jolt / Math.max(speed, 1e-6), most, middle: middle.divideScalar(count) }
    }
    const still = () => { air.time += STEP; avatar.motion.update(STEP) }, alive = () => avatar.update(STEP, watcher)
    avatar.play('idle.vrma'); air.strength = 0; avatar.settleTo(4, watcher); run(3, still)
    const rest = run(.5, still)
    air.strength = 1; const wind = run(6, still); const idle = run(4, alive); avatar.play('no.vrma'); const no = run(3, alive)
    const f = (x) => x.toFixed(2)
    return `rest ${f(rest.speed)} | wind v ${f(wind.speed)} j ${f(wind.jolt)} most ${f(wind.most)} push ${wind.middle.sub(rest.middle).toArray().map(f)} | idle v ${f(idle.speed)} j ${f(idle.jolt)} | no v ${f(no.speed)} j ${f(no.jolt)} most ${f(no.most)}`
  }
  const kept = { time: air.time, strength: air.strength }
  const lines = [`A ${measure(all.A)}`]
  for (const { wind = WIND[kind], hz = 90, ...settings } of candidates) {
    WIND[kind] = wind; cloth.system.setFrequency(hz)
    for (const { i } of mine) tuneCloth({ simulation: cloth.simulations[i], settings })
    lines.push(`B ${measure(all.B)} << ${JSON.stringify({ wind, hz, ...settings })}`)
  }
  Object.assign(air, kept)
  return lines.join('\n')
})
