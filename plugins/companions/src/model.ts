import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'
import type { VRM } from '@pixiv/three-vrm'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/** Draws a VRM once a frame and reports what it holds. */
export async function draw(canvas: HTMLCanvasElement, data: ArrayBuffer): Promise<string> {
  const loader = new GLTFLoader()
  loader.register((parser) => new VRMLoaderPlugin(parser))
  const gltf = await loader.parseAsync(data, '')
  const vrm = gltf.userData['vrm'] as VRM
  VRMUtils.rotateVRM0(vrm)

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(480, 640, false)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x8899aa)
  const light = new THREE.DirectionalLight(0xffffff, Math.PI)
  light.position.set(1, 1, 1)
  scene.add(light, vrm.scene)
  const box = new THREE.Box3().setFromObject(vrm.scene)
  const height = box.max.y - box.min.y
  const camera = new THREE.PerspectiveCamera(30, 480 / 640, 0.1, 50)
  camera.position.set(0, box.min.y + height / 2, height * 2.1)

  const textures = new Set<THREE.Texture>()
  let loaded = 0
  vrm.scene.traverse((object) => {
    object.frustumCulled = false
    const material = (object as THREE.Mesh).material as
      | THREE.Material
      | THREE.Material[]
      | undefined
    for (const one of material === undefined ? [] : [material].flat()) {
      for (const value of Object.values(one))
        if (value instanceof THREE.Texture) textures.add(value)
      const uniforms = (one as THREE.ShaderMaterial).uniforms ?? {}
      for (const uniform of Object.values(uniforms))
        if (uniform?.value instanceof THREE.Texture) textures.add(uniform.value)
    }
  })
  for (const texture of textures)
    if ((texture.image as { width?: number } | null)?.width) loaded += 1

  const timer = new THREE.Timer()
  const frame = () => {
    if (!canvas.isConnected) {
      renderer.dispose()
      return
    }
    requestAnimationFrame(frame)
    timer.update()
    vrm.update(Math.min(timer.getDelta(), 0.05))
    renderer.render(scene, camera)
  }
  frame()
  return `VRM ${vrm.meta.metaVersion}, ${loaded} of ${textures.size} textures decoded, ${renderer.info.render.triangles} triangles`
}
