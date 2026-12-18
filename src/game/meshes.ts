import * as THREE from 'three'
import {
  BACKSTOP_H,
  BACKSTOP_W,
  BLUE,
  CAN_D,
  CAN_GREEN,
  CAN_H,
  CARPET_BLUE,
  CARPET_RED,
  FIELD_L,
  FIELD_W,
  GRAY_TOTE,
  HALF_L,
  HALF_W,
  LANDFILL_DEPTH,
  LITTER_D,
  LITTER_GREEN,
  LITTER_L,
  PLATFORM_H,
  RED,
  STEP_H,
  STEP_HALF,
  STEP_W,
  TOTE_H,
  TOTE_L,
  TOTE_W,
  YELLOW_TOTE,
  autoZone,
  landmarkZ,
  platformLayout,
  type Alliance,
} from './constants'
import type { Piece, RobotProfile } from './types'

const matCache = new Map<string, THREE.MeshLambertMaterial>()

export function lambert(color: number, flat = true): THREE.MeshLambertMaterial {
  const key = `${color}:${flat ? 1 : 0}`
  let mat = matCache.get(key)
  if (!mat) {
    mat = new THREE.MeshLambertMaterial({ color, flatShading: flat })
    matCache.set(key, mat)
  }
  return mat
}

function box(
  w: number,
  h: number,
  d: number,
  color: number,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color))
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function tape(w: number, d: number, color: number, x: number, z: number, y = 0.02): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), lambert(color, false))
  mesh.position.set(x, y, z)
  mesh.receiveShadow = true
  return mesh
}

export function buildField(): THREE.Group {
  const root = new THREE.Group()
  root.name = 'field'

  const redCarpet = new THREE.Mesh(
    new THREE.PlaneGeometry(FIELD_W, HALF_L - STEP_HALF),
    lambert(CARPET_RED, false),
  )
  redCarpet.rotation.x = -Math.PI / 2
  redCarpet.position.set(0, 0, -(STEP_HALF + (HALF_L - STEP_HALF) / 2))
  redCarpet.receiveShadow = true
  root.add(redCarpet)

  const blueCarpet = redCarpet.clone()
  blueCarpet.material = lambert(CARPET_BLUE, false)
  blueCarpet.position.z = STEP_HALF + (HALF_L - STEP_HALF) / 2
  root.add(blueCarpet)

  const step = box(FIELD_W, STEP_H, STEP_W, 0xf2f2f0, 0, STEP_H / 2, 0)
  root.add(step)
  root.add(box(FIELD_W, STEP_H + 0.04, 0.04, RED, 0, (STEP_H + 0.04) / 2, -STEP_HALF))
  root.add(box(FIELD_W, STEP_H + 0.04, 0.04, BLUE, 0, (STEP_H + 0.04) / 2, STEP_HALF))

  for (const alliance of ['red', 'blue'] as Alliance[]) {
    const color = alliance === 'red' ? RED : BLUE
    const zone = autoZone(alliance)
    const zc = (zone.minZ + zone.maxZ) / 2
    const xc = 0
    const zw = zone.maxZ - zone.minZ
    const xw = zone.maxX - zone.minX
    root.add(tape(xw, 0.16, color, xc, zone.minZ))
    root.add(tape(xw, 0.16, color, xc, zone.maxZ))
    root.add(tape(0.16, zw, color, zone.minX, zc))
    root.add(tape(0.16, zw, color, zone.maxX, zc))

    const lz = landmarkZ(alliance)
    root.add(tape(0.34, 0.16, color, 0, lz, 0.025))
    root.add(tape(0.16, 0.34, color, 0, lz, 0.025))

    const landZ = alliance === 'red' ? -STEP_HALF - LANDFILL_DEPTH : STEP_HALF + LANDFILL_DEPTH
    root.add(tape(FIELD_W, 0.16, 0xf5f5f5, 0, landZ))

    const stageEdge = landmarkZ(alliance) + (alliance === 'red' ? 1 : -1) * (8 + 11 / 12)
    const stageDir = alliance === 'red' ? -1 : 1
    const stageCenterZ = stageEdge + stageDir * 2
    for (const cx of [-4.5, 0, 4.5]) {
      root.add(tape(1.75, 0.12, color, cx, stageCenterZ - stageDir * 2))
      root.add(tape(1.75, 0.12, color, cx, stageCenterZ + stageDir * 2))
      root.add(tape(0.12, 4, color, cx - 0.875, stageCenterZ))
      root.add(tape(0.12, 4, color, cx + 0.875, stageCenterZ))
    }

    for (const side of [-1, 1] as const) {
      const p = platformLayout(alliance, side)
      const cx = (p.minX + p.maxX) / 2
      const cz = (p.minZ + p.maxZ) / 2
      const plat = box(p.maxX - p.minX, PLATFORM_H, p.maxZ - p.minZ, 0xffffff, cx, PLATFORM_H / 2, cz)
      root.add(plat)

      const rampW = 0.57
      const innerRamp = box(rampW, 0.08, p.maxZ - p.minZ, 0xe8e8e4, p.innerX - side * rampW * 0.5, 0.05, cz)
      innerRamp.rotation.z = side * 0.28
      root.add(innerRamp)
      const outerRamp = box(rampW, 0.08, p.maxZ - p.minZ, 0xe8e8e4, p.outerX + side * rampW * 0.5, 0.05, cz)
      outerRamp.rotation.z = -side * 0.28
      root.add(outerRamp)

      const back = box(BACKSTOP_W, BACKSTOP_H, 0.12, 0x1a1a1a, cx, BACKSTOP_H / 2, p.backstopZ)
      root.add(back)
      for (let i = 0; i < 6; i++) {
        const y = PLATFORM_H + (9.375 + i * 11.875) / 12
        root.add(box(BACKSTOP_W * 0.92, 0.03, 0.13, 0xf5f5f5, cx, y, p.backstopZ))
      }
    }

    const wallZ = alliance === 'red' ? -HALF_L - 0.2 : HALF_L + 0.2
    root.add(box(FIELD_W + 0.6, 6.5, 0.28, 0x2a2e36, 0, 3.25, wallZ))
    root.add(box(FIELD_W + 0.6, 0.35, 0.32, color, 0, 6.35, wallZ))
    for (const hx of [-9.2, 9.2]) {
      const chuteZ = alliance === 'red' ? -HALF_L + 0.15 : HALF_L - 0.15
      root.add(box(1.7, 1.35, 0.5, 0x3a404c, hx, 2.15, chuteZ))
      root.add(box(1.55, 0.12, 2.4, color, hx, 1.45, alliance === 'red' ? -HALF_L + 1.3 : HALF_L - 1.3))
      root.add(box(0.55, 0.55, 0.4, 0x22262e, hx, 4.7, chuteZ))
    }
    const binZ = alliance === 'red' ? -HALF_L - 1.3 : HALF_L + 1.3
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 2.54, 12), lambert(0xf2f2f0))
    bin.position.set(0, 1.27, binZ)
    root.add(bin)
  }

  const railH = 1.7
  root.add(box(0.12, railH, FIELD_L, 0xd0d5de, -HALF_W - 0.08, railH / 2, 0))
  root.add(box(0.12, railH, FIELD_L, 0xd0d5de, HALF_W + 0.08, railH / 2, 0))
  root.add(box(FIELD_W + 0.3, 0.18, 0.18, 0xf0c419, 0, 0.12, -HALF_L))
  root.add(box(FIELD_W + 0.3, 0.18, 0.18, 0xf0c419, 0, 0.12, HALF_L))

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 90), lambert(0x0b0d12, false))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.04
  ground.receiveShadow = true
  root.add(ground)

  return root
}

export function buildPieceMesh(piece: Piece): THREE.Group {
  const g = new THREE.Group()
  g.name = piece.id
  if (piece.kind === 'gray' || piece.kind === 'yellow') {
    const color = piece.kind === 'yellow' ? YELLOW_TOTE : GRAY_TOTE
    const body = box(TOTE_L, TOTE_H * 0.92, TOTE_W, color, 0, TOTE_H * 0.46, 0)
    const lid = box(TOTE_L * 0.98, TOTE_H * 0.1, TOTE_W * 0.98, piece.kind === 'yellow' ? 0xffd84a : 0xa4a8b0, 0, TOTE_H * 0.95, 0)
    const rim = box(TOTE_L * 1.02, 0.05, TOTE_W * 1.02, 0x5c6168, 0, TOTE_H * 0.08, 0)
    g.add(body, lid, rim)
    if (piece.kind === 'yellow') {
      g.add(box(0.18, 0.08, TOTE_W * 0.7, 0xf7f7f2, TOTE_L * 0.42, TOTE_H * 0.55, 0))
      g.add(box(0.18, 0.08, TOTE_W * 0.7, 0xf7f7f2, -TOTE_L * 0.42, TOTE_H * 0.55, 0))
    }
  } else if (piece.kind === 'can') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(CAN_D / 2, CAN_D / 2 * 0.96, CAN_H * 0.9, 14), lambert(CAN_GREEN))
    body.position.y = CAN_H * 0.45
    body.castShadow = true
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(CAN_D / 2 * 1.02, CAN_D / 2 * 1.02, 0.1, 14), lambert(0x248a38))
    lid.position.y = CAN_H * 0.94
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 10), lambert(0x145c24))
    hole.position.y = CAN_H * 0.96
    g.add(body, lid, hole)
  } else {
    const noodle = new THREE.Mesh(
      new THREE.CylinderGeometry(LITTER_D / 2, LITTER_D / 2, LITTER_L, 8),
      lambert(LITTER_GREEN),
    )
    noodle.rotation.z = Math.PI / 2
    noodle.position.y = LITTER_D / 2
    noodle.castShadow = true
    g.add(noodle)
    const ringColor = piece.alliance === 'blue' ? BLUE : RED
    for (const ox of [-1.3, 1.3]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(LITTER_D / 2 + 0.02, LITTER_D / 2 + 0.02, 0.12, 8), lambert(ringColor))
      ring.rotation.z = Math.PI / 2
      ring.position.set(ox, LITTER_D / 2, 0)
      g.add(ring)
    }
  }
  g.userData.pieceId = piece.id
  return g
}

function wheel(radius: number, width: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 10), lambert(color))
  mesh.rotation.z = Math.PI / 2
  mesh.castShadow = true
  return mesh
}

export interface RobotRig {
  root: THREE.Group
  elevator: THREE.Group
  intake: THREE.Group
  canArm: THREE.Group
  burglar: THREE.Group
  wrist: THREE.Group
  robin: THREE.Group | null
  wheels: THREE.Mesh[]
}

export function buildRobotMesh(profile: RobotProfile): RobotRig {
  const root = new THREE.Group()
  root.name = `robot-${profile.id}`
  const { chassis, accent, bumper } = profile.colors

  const body = box(2.15, 0.55, 2.45, chassis, 0, 0.42, 0)
  root.add(body)
  root.add(box(2.35, 0.28, 0.28, bumper, 0, 0.22, 1.28))
  root.add(box(2.35, 0.28, 0.28, bumper, 0, 0.22, -1.28))
  root.add(box(0.28, 0.28, 2.3, bumper, 1.22, 0.22, 0))
  root.add(box(0.28, 0.28, 2.3, bumper, -1.22, 0.22, 0))

  const plate = box(0.7, 0.32, 0.06, accent, 0, 0.55, 1.42)
  root.add(plate)

  const wheels: THREE.Mesh[] = []
  const wheelColor = profile.drive === 'mecanum' ? 0x333840 : 0x22262c
  for (const [x, z] of [
    [-1.05, 0.85],
    [1.05, 0.85],
    [-1.05, -0.85],
    [1.05, -0.85],
  ] as const) {
    const w = wheel(0.28, 0.22, wheelColor)
    w.position.set(x, 0.28, z)
    root.add(w)
    wheels.push(w)
  }
  if (profile.drive === 'hdrive') {
    const center = wheel(0.24, 0.28, 0x444a55)
    center.rotation.z = 0
    center.rotation.x = Math.PI / 2
    center.position.set(0, 0.2, 0)
    center.name = 'drop-center'
    root.add(center)
    wheels.push(center)
  }
  if (profile.drive === 'mecanum') {
    for (const w of wheels) {
      w.material = lambert(0x2c3138)
    }
  }

  const elevator = new THREE.Group()
  elevator.name = 'elevator'
  const railL = box(0.1, 5.4, 0.1, accent, -0.55, 2.8, -0.85)
  const railR = box(0.1, 5.4, 0.1, accent, 0.55, 2.8, -0.85)
  elevator.add(railL, railR)
  const carriage = box(1.3, 0.12, 0.7, chassis, 0, 0.7, -0.55)
  carriage.name = 'carriage'
  elevator.add(carriage)
  if (profile.id === '548') {
    elevator.add(box(0.08, 5.2, 0.08, 0x888c94, 0, 2.7, -0.95))
  }
  root.add(elevator)

  const intake = new THREE.Group()
  intake.name = 'intake'
  const rollerL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.3, 8), lambert(0x22262c))
  rollerL.rotation.z = Math.PI / 2
  rollerL.position.set(0, 0.28, 1.45)
  const armL = box(0.12, 0.12, 0.7, accent, -0.7, 0.35, 1.2)
  const armR = box(0.12, 0.12, 0.7, accent, 0.7, 0.35, 1.2)
  intake.add(rollerL, armL, armR)
  if (profile.id === '33') {
    armL.position.x = -0.95
    armR.position.x = 0.95
  }
  root.add(intake)

  const canArm = new THREE.Group()
  canArm.name = 'canArm'
  const reach = profile.longCanArm ? 1.8 : 1.15
  canArm.add(box(0.12, 0.12, reach, accent, 0.85, 1.1, 0.4))
  canArm.add(box(0.45, 0.1, 0.18, 0x333840, 0.85, 1.05, 0.4 + reach / 2))
  canArm.position.set(0, 0, 0)
  root.add(canArm)

  const wrist = new THREE.Group()
  wrist.name = 'wrist'
  if (profile.canWrist) {
    wrist.add(box(0.5, 0.12, 0.5, 0xf4f1e8, 0, 1.35, 0.9))
    wrist.add(box(0.12, 0.35, 0.12, accent, 0.22, 1.2, 0.9))
    wrist.add(box(0.12, 0.35, 0.12, accent, -0.22, 1.2, 0.9))
  }
  root.add(wrist)

  const burglar = new THREE.Group()
  burglar.name = 'burglar'
  if (profile.burglar) {
    burglar.add(box(0.1, 0.1, 1.6, 0xd0d4dc, -0.9, 1.6, 0.2))
    burglar.add(box(0.28, 0.08, 0.18, accent, -0.9, 1.55, 1.05))
    burglar.visible = false
  }
  root.add(burglar)

  let robin: THREE.Group | null = null
  if (profile.robin) {
    robin = new THREE.Group()
    robin.name = 'robin'
    robin.add(box(1.3, 0.4, 1.4, 0x1a1d24, 0, 0.35, 0))
    robin.add(box(1.45, 0.2, 0.2, 0xc62828, 0, 0.2, 0.75))
    robin.add(box(0.08, 3.2, 0.08, 0xc62828, -0.35, 1.8, -0.4))
    robin.add(box(0.08, 3.2, 0.08, 0xc62828, 0.35, 1.8, -0.4))
    root.add(robin)
  }

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true
      obj.receiveShadow = true
    }
  })

  return { root, elevator, intake, canArm, burglar, wrist, robin, wheels }
}

export function syncPieceMesh(mesh: THREE.Object3D, piece: Piece): void {
  mesh.position.set(piece.x, piece.y, piece.z)
  mesh.rotation.y = piece.yaw
  mesh.visible = true
}
