import * as THREE from 'three'
import { buildRobotMesh } from './meshes'
import { ROBOT_BY_ID } from './robots'
import type { RobotId } from './types'

export function mountRobotPreview(canvas: HTMLCanvasElement, robotId: RobotId): () => void {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40)
  camera.position.set(2.35, 1.25, 3.55)
  camera.lookAt(0, 0.38, 0)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.45))
  const sun = new THREE.DirectionalLight(0xffffff, 1.55)
  sun.position.set(4, 8, 3)
  scene.add(sun)
  const fill = new THREE.DirectionalLight(0x9ecbff, 0.55)
  fill.position.set(-4, 3, -2)
  scene.add(fill)
  const rig = buildRobotMesh(ROBOT_BY_ID[robotId], { deckNumber: false })
  rig.root.rotation.y = 0
  scene.add(rig.root)

  let raf = 0
  const resize = () => {
    const w = canvas.clientWidth || 180
    const h = canvas.clientHeight || 140
    renderer.setSize(w, h, false)
    camera.aspect = w / Math.max(1, h)
    camera.updateProjectionMatrix()
  }
  resize()
  const tick = () => {
    raf = requestAnimationFrame(tick)
    rig.root.rotation.y += 0.005
    renderer.render(scene, camera)
  }
  tick()
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  return () => {
    cancelAnimationFrame(raf)
    ro.disconnect()
    renderer.dispose()
  }
}
