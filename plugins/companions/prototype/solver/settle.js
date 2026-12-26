// Run inside the page: mean tip speed in cm/s, each second after the wind stops, with frames of uneven length.
(() => {
  const { avatars, air } = window.solver
  const kept = { ...air }
  const pieces = avatars().B.vrm.scene.userData.pieces
  const lines = Object.entries(avatars()).map(([key, avatar]) => {
    const { scene } = avatar.vrm
    const V = scene.position.constructor
    const tips = pieces.flatMap(({ chains }) => chains.map((chain) => scene.getObjectByName(chain.at(-1).name)))
    const places = () => { scene.updateWorldMatrix(true, true); return tips.map((tip) => tip.getWorldPosition(new V())) }
    avatar.play('idle.vrma')
    air.strength = 1
    avatar.settleTo(8, new V(0, 1.3, 3))
    air.strength = 0
    const seconds = []
    for (let second = 0; second < 8; second += 1) {
      let before = places(), sum = 0, passed = 0
      while (passed < 1) {
        const delta = 0.012 + 0.025 * Math.abs(Math.sin(passed * 91 + second))
        passed += delta
        air.time += delta
        avatar.motion.update(delta)
        const now = places()
        sum += now.reduce((all, at, i) => all + at.distanceTo(before[i]), 0) / tips.length
        before = now
      }
      seconds.push(((sum * 100) / passed).toFixed(3))
    }
    return `${key} ${seconds.join('  ')}`
  })
  air.time = kept.time
  air.strength = kept.strength
  return lines.join('\n')
})()
