// The page's half of clip-check.sh: follows how a forearm turns on the stage, frame by frame.
import type { Object3D, Quaternion, Scene } from 'three'

// three.js announces each scene it makes to its developer tools, which stand in for here
const scenes: Scene[] = []
const isScene = (made: unknown): made is Scene =>
  typeof made === 'object' && made !== null && 'isScene' in made
const devtools = new EventTarget()
devtools.addEventListener('observe', (event) => {
  if (event instanceof CustomEvent && isScene(event.detail)) scenes.push(event.detail)
})
Object.assign(window, { __THREE_DEVTOOLS__: devtools })

// A bone of the default avatar that the clips turn. Between frames it holds the clips' pose alone,
// without what the vitals add.
const forearm = (): Object3D => {
  const found = scenes.at(-1)?.getObjectByName('Normalized_J_Bip_L_LowerArm')
  if (found === undefined) throw new Error('The default avatar is not on the stage.')
  return found
}

let poses: Quaternion[] = []
let isFollowing = false
const follow = (): void => {
  if (!isFollowing) return
  poses.push(forearm().quaternion.clone())
  requestAnimationFrame(follow)
}

const clipCheck = {
  start: (): void => {
    poses = []
    isFollowing = true
    follow()
  },
  // How far the forearm is from its first pose, in radians
  away: (): number => forearm().quaternion.angleTo(poses[0] ?? forearm().quaternion),
  // What the forearm did since the start: how far it went from its first pose, in radians, how often,
  // how far from it it ended, and the most it turned in one frame
  stop: (): Record<string, number> => {
    isFollowing = false
    const first = poses.at(0)
    if (first === undefined) throw new Error('Nothing was followed.')
    const away = poses.map((pose) => pose.angleTo(first))
    const farthest = Math.max(...away)
    const isOut = away.map((angle) => angle > farthest / 2)
    return {
      frames: poses.length,
      farthest,
      times: isOut.filter((out, i) => out && !(isOut[i - 1] ?? false)).length,
      end: Math.max(...away.slice(-10)),
      step: Math.max(...poses.slice(1).map((pose, i) => pose.angleTo(poses[i] ?? pose))),
    }
  },
}
Object.assign(window, { clipCheck })
