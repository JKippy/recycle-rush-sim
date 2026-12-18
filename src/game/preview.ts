import * as THREE from 'three'
import { buildRobotMesh } from './meshes'
import { ROBOT_BY_ID } from './robots'
import type { RobotId } from './types'

export function mountRobotPreview(canvas: HTMLCanvasElement, robotId: RobotId): () => void {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 40)
  camera.position.set(3.4, 2.6, 4.2)
  camera.lookAt(0, 1.1, 0)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.1))
  const sun = new THREE.DirectionalLight(0xffffff, 1.2)
  sun.position.set(4, 8, 3)
  scene.add(sun)
  const rig = buildRobotMesh(ROBOT_BY_ID[robotId])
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
    rig.root.rotation.y += 0.012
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
