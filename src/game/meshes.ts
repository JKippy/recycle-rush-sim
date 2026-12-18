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
  HP_WALL_INSET,
  LANDFILL_DEPTH,
  LITTER_CHUTE,
  LITTER_CHUTE_BOTTOM,
  LITTER_D,
  LITTER_GREEN,
  LITTER_L,
  PLATFORM_H,
  PLATFORM_L,
  PLATFORM_W,
  RED,
  STEP_H,
  STEP_HALF,
  STEP_W,
  TOTE_CHUTE_BOTTOM,
  TOTE_CHUTE_H,
  TOTE_CHUTE_W,
  TOTE_H,
  TOTE_L,
  TOTE_W,
  YELLOW_TOTE,
  autoZone,
  hpChutePose,
  landmarkZ,
  platformLayout,
  stagingCenters,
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

function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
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

  const redCarpet = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_W, HALF_L - STEP_HALF), lambert(CARPET_RED, false))
  redCarpet.rotation.x = -Math.PI / 2
  redCarpet.position.set(0, 0, -(STEP_HALF + (HALF_L - STEP_HALF) / 2))
  redCarpet.receiveShadow = true
  root.add(redCarpet)

  const blueCarpet = redCarpet.clone()
  blueCarpet.material = lambert(CARPET_BLUE, false)
  blueCarpet.position.z = STEP_HALF + (HALF_L - STEP_HALF) / 2
  root.add(blueCarpet)

  root.add(box(FIELD_W, STEP_H, STEP_W, 0xf2f2f0, 0, STEP_H / 2, 0))
  root.add(box(FIELD_W, STEP_H + 0.04, 0.04, RED, 0, (STEP_H + 0.04) / 2, -STEP_HALF))
  root.add(box(FIELD_W, STEP_H + 0.04, 0.04, BLUE, 0, (STEP_H + 0.04) / 2, STEP_HALF))

  for (const alliance of ['red', 'blue'] as Alliance[]) {
    const color = alliance === 'red' ? RED : BLUE
    const zone = autoZone(alliance)
    const zc = (zone.minZ + zone.maxZ) / 2
    const zw = zone.maxZ - zone.minZ
    root.add(tape(FIELD_W, 0.16, color, 0, zone.minZ))
    root.add(tape(FIELD_W, 0.16, color, 0, zone.maxZ))
    root.add(tape(0.16, zw, color, -HALF_W + 0.08, zc))
    root.add(tape(0.16, zw, color, HALF_W - 0.08, zc))

    const lz = landmarkZ(alliance)
    root.add(tape(0.34, 0.16, color, 0, lz, 0.025))
    root.add(tape(0.16, 0.34, color, 0, lz, 0.025))

    const landZ = alliance === 'red' ? -STEP_HALF - LANDFILL_DEPTH : STEP_HALF + LANDFILL_DEPTH
    root.add(tape(FIELD_W, 0.16, 0xf5f5f5, 0, landZ))

    for (const slot of stagingCenters(alliance)) {
      const hw = 2
      const hd = 0.875
      root.add(tape(4, 0.12, color, slot.x, slot.z - hd))
      root.add(tape(4, 0.12, color, slot.x, slot.z + hd))
      root.add(tape(0.12, 1.75, color, slot.x - hw, slot.z))
      root.add(tape(0.12, 1.75, color, slot.x + hw, slot.z))
    }

    for (const side of [-1, 1] as const) {
      const p = platformLayout(alliance, side)
      const cx = (p.minX + p.maxX) / 2
      const cz = (p.minZ + p.maxZ) / 2
      root.add(box(PLATFORM_L, PLATFORM_H, PLATFORM_W, 0xf7f7f4, cx, PLATFORM_H / 2, cz))

      const rampD = 0.57
      const innerSign = p.innerZ < cz ? -1 : 1
      const innerRamp = box(PLATFORM_L, 0.07, rampD, 0xe8e8e4, cx, 0.05, p.innerZ + innerSign * rampD * 0.15)
      innerRamp.rotation.x = innerSign * 0.28
      root.add(innerRamp)
      const outerSign = -innerSign
      const outerRamp = box(PLATFORM_L, 0.07, rampD, 0xe8e8e4, cx, 0.05, p.outerZ + outerSign * rampD * 0.15)
      outerRamp.rotation.x = outerSign * 0.28
      root.add(outerRamp)

      root.add(box(0.14, BACKSTOP_H, BACKSTOP_W, 0x1a1a1a, p.backstopX, BACKSTOP_H / 2, cz))
      for (let i = 0; i < 6; i++) {
        const y = PLATFORM_H + (9.375 + i * 11.875) / 12
        root.add(box(0.15, 0.03, BACKSTOP_W * 0.92, 0xf5f5f5, p.backstopX, y, cz))
      }
    }

    const wallZ = alliance === 'red' ? -HALF_L - 0.2 : HALF_L + 0.2
    const wallSpan = FIELD_W - HP_WALL_INSET * 2
    root.add(box(wallSpan, 6.5, 0.28, 0x2a2e36, 0, 3.25, wallZ))
    root.add(box(wallSpan, 0.35, 0.32, color, 0, 6.35, wallZ))
    for (const px of [-wallSpan / 3, 0, wallSpan / 3]) {
      root.add(box(wallSpan / 3 - 0.12, 2.9, 0.08, 0x3a4250, px, 1.5, wallZ + (alliance === 'red' ? 0.16 : -0.16)))
    }

    for (const side of [-1, 1] as const) {
      const pose = hpChutePose(alliance, side)
      const station = new THREE.Group()
      station.position.set(pose.x, 0, pose.z)
      station.rotation.y = pose.yaw
      station.add(box(HP_WALL_INSET * 1.35, 6.5, 0.16, 0xd8dee8, 0, 3.25, 0))
      station.add(box(TOTE_CHUTE_W, TOTE_CHUTE_H, 0.22, 0x1b1f27, 0, TOTE_CHUTE_BOTTOM + TOTE_CHUTE_H / 2, 0.08))
      const chute = box(TOTE_CHUTE_W * 0.92, 0.08, 2.5, color, 0, TOTE_CHUTE_BOTTOM + 0.55, -1.15)
      chute.rotation.x = alliance === 'red' ? -0.38 : 0.38
      station.add(chute)
      station.add(box(LITTER_CHUTE, LITTER_CHUTE, 0.2, 0x111318, 0, LITTER_CHUTE_BOTTOM + LITTER_CHUTE / 2, 0.1))
      station.add(box(0.7, 0.7, 0.08, 0xf4f6fb, side * 0.9, 4.8, 0.1))
      root.add(station)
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
    g.add(box(TOTE_L, TOTE_H * 0.92, TOTE_W, color, 0, TOTE_H * 0.46, 0))
    g.add(box(TOTE_L * 0.98, TOTE_H * 0.1, TOTE_W * 0.98, piece.kind === 'yellow' ? 0xffd84a : 0xa4a8b0, 0, TOTE_H * 0.95, 0))
    g.add(box(TOTE_L * 1.02, 0.05, TOTE_W * 1.02, 0x5c6168, 0, TOTE_H * 0.08, 0))
    if (piece.kind === 'yellow') {
      g.add(box(0.18, 0.08, TOTE_W * 0.7, 0xf7f7f2, TOTE_L * 0.42, TOTE_H * 0.55, 0))
      g.add(box(0.18, 0.08, TOTE_W * 0.7, 0xf7f7f2, -TOTE_L * 0.42, TOTE_H * 0.55, 0))
    }
  } else if (piece.kind === 'can') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(CAN_D / 2, (CAN_D / 2) * 0.96, CAN_H * 0.9, 14), lambert(CAN_GREEN))
    body.position.y = CAN_H * 0.45
    body.castShadow = true
    const lid = new THREE.Mesh(new THREE.CylinderGeometry((CAN_D / 2) * 1.02, (CAN_D / 2) * 1.02, 0.1, 14), lambert(0x248a38))
    lid.position.y = CAN_H * 0.94
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 10), lambert(0x145c24))
    hole.position.y = CAN_H * 0.96
    g.add(body, lid, hole)
  } else {
    const noodle = new THREE.Mesh(new THREE.CylinderGeometry(LITTER_D / 2, LITTER_D / 2, LITTER_L, 8), lambert(LITTER_GREEN))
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
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 12), lambert(color))
  mesh.rotation.z = Math.PI / 2
  mesh.castShadow = true
  return mesh
}

function omniWheel(radius: number, width: number, color: number, roller: number): THREE.Group {
  const g = new THREE.Group()
  g.add(wheel(radius, width, color))
  for (let i = 0; i < 8; i++) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, width * 0.92, 6), lambert(roller))
    const a = (i / 8) * Math.PI * 2
    r.position.set(Math.cos(a) * radius * 0.72, Math.sin(a) * radius * 0.72, 0)
    r.rotation.z = a
    g.add(r)
  }
  return g
}

function numberTexture(team: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#fffdf6'
    ctx.fillRect(0, 0, 512, 256)
    ctx.fillStyle = '#0b0d12'
    ctx.font = '900 176px Arial, Helvetica, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#0b0d12'
    ctx.lineWidth = 10
    ctx.strokeText(team, 256, 136)
    ctx.fillText(team, 256, 136)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  tex.anisotropy = 8
  tex.colorSpace = THREE.SRGBColorSpace
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = false
  return tex
}

function numberPlate(team: string): THREE.Group {
  const g = new THREE.Group()
  g.add(box(1.36, 0.4, 0.04, 0x111318, 0, 0, 0))
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.28, 0.34),
    new THREE.MeshBasicMaterial({ map: numberTexture(team), toneMapped: false }),
  )
  plate.position.z = 0.028
  plate.renderOrder = 2
  g.add(plate)
  return g
}

function topNumberPlate(team: string, w: number, d: number): THREE.Group {
  const g = new THREE.Group()
  g.add(box(w + 0.08, 0.03, d + 0.08, 0x111318, 0, 0, 0))
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: numberTexture(team), toneMapped: false }),
  )
  plate.rotation.x = -Math.PI / 2
  plate.rotation.z = Math.PI
  plate.position.y = 0.02
  plate.renderOrder = 2
  g.add(plate)
  return g
}

export interface RobotRig {
  root: THREE.Group
  elevator: THREE.Group
  intake: THREE.Group
  canArm: THREE.Group
  burglar: THREE.Group
  wrist: THREE.Group
  robin: THREE.Group | null
  wheels: THREE.Object3D[]
  rollers: THREE.Object3D[]
}

export function buildRobotMesh(profile: RobotProfile, opts?: { deckNumber?: boolean }): RobotRig {
  const root = new THREE.Group()
  root.name = `robot-${profile.id}`
  const { chassis, accent, bumper } = profile.colors
  const wheels: THREE.Object3D[] = []
  const rollers: THREE.Object3D[] = []

  const length = profile.id === '148' ? 2.55 : profile.id === '33' ? 2.5 : 2.35
  const width = profile.id === '548' ? 2.45 : profile.id === '33' ? 2.4 : 2.2
  root.add(box(width, 0.42, length, chassis, 0, 0.4, 0))
  root.add(box(width + 0.18, 0.4, 0.26, bumper, 0, 0.24, length / 2 + 0.08))
  root.add(box(width + 0.18, 0.4, 0.26, bumper, 0, 0.24, -length / 2 - 0.08))
  root.add(box(0.26, 0.4, length, bumper, width / 2 + 0.06, 0.24, 0))
  root.add(box(0.26, 0.4, length, bumper, -width / 2 - 0.06, 0.24, 0))

  const frontPlate = numberPlate(profile.team)
  frontPlate.position.set(0, 0.26, length / 2 + 0.24)
  root.add(frontPlate)
  const rearPlate = numberPlate(profile.team)
  rearPlate.position.set(0, 0.26, -length / 2 - 0.24)
  rearPlate.rotation.y = Math.PI
  root.add(rearPlate)
  const leftPlate = numberPlate(profile.team)
  leftPlate.position.set(-width / 2 - 0.22, 0.26, 0)
  leftPlate.rotation.y = -Math.PI / 2
  leftPlate.scale.set(1.05, 1, 1)
  root.add(leftPlate)
  const rightPlate = numberPlate(profile.team)
  rightPlate.position.set(width / 2 + 0.22, 0.26, 0)
  rightPlate.rotation.y = Math.PI / 2
  rightPlate.scale.set(1.05, 1, 1)
  root.add(rightPlate)

  if (opts?.deckNumber !== false) {
    const deckPlate = topNumberPlate(profile.team, Math.min(1.95, width * 0.82), 0.78)
    deckPlate.position.set(0, 0.63, length * 0.12)
    root.add(deckPlate)
  }

  const wheelColor = profile.drive === 'mecanum' ? 0x2c3138 : 0x1c2026
  const rollerColor = profile.id === '33' ? 0xf0c419 : profile.id === '1711' ? 0xd0d4dc : 0x8b919c
  for (const [x, z] of [
    [-width / 2 + 0.08, length / 2 - 0.38],
    [width / 2 - 0.08, length / 2 - 0.38],
    [-width / 2 + 0.08, -length / 2 + 0.38],
    [width / 2 - 0.08, -length / 2 + 0.38],
  ] as const) {
    if (profile.drive === 'omni' || profile.drive === 'westcoast' || profile.drive === 'mecanum') {
      const w = omniWheel(0.28, 0.22, wheelColor, rollerColor)
      w.position.set(x, 0.28, z)
      root.add(w)
      wheels.push(w)
      rollers.push(w)
    } else {
      const w = wheel(0.3, 0.24, wheelColor)
      w.position.set(x, 0.3, z)
      root.add(w)
      wheels.push(w)
    }
  }

  if (profile.drive === 'hdrive') {
    const center = wheel(0.22, 0.34, 0x555c68)
    center.rotation.z = 0
    center.rotation.x = Math.PI / 2
    center.position.set(0, 0.2, 0)
    center.name = 'drop-center'
    root.add(center)
    wheels.push(center)
    root.add(box(0.7, 0.12, 0.7, 0x2a2e36, 0, 0.18, 0))
  }

  const mastH = profile.id === '548' ? 5.1 : profile.id === '1023' ? 6.1 : 5.7
  const elevator = new THREE.Group()
  elevator.name = 'elevator'
  elevator.add(box(0.1, mastH, 0.1, accent, -0.52, mastH / 2, -0.82))
  elevator.add(box(0.1, mastH, 0.1, accent, 0.52, mastH / 2, -0.82))
  elevator.add(box(1.15, 0.08, 0.08, chassis, 0, mastH - 0.1, -0.82))
  const carriage = box(1.28, 0.12, 0.72, chassis, 0, 0.7, -0.52)
  carriage.name = 'carriage'
  elevator.add(carriage)
  if (profile.id === '548') elevator.add(box(0.08, mastH - 0.2, 0.08, 0xd8dce4, 0, mastH / 2, -0.95))
  if (profile.id === '1023') {
    elevator.add(box(0.08, mastH, 0.08, 0xc62828, -0.62, mastH / 2, -0.7))
    elevator.add(box(0.08, mastH, 0.08, 0xc62828, 0.62, mastH / 2, -0.7))
  }
  root.add(elevator)

  const intake = new THREE.Group()
  intake.name = 'intake'
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, profile.id === '33' ? 1.7 : 1.35, 10), lambert(0x22262c))
  roller.rotation.z = Math.PI / 2
  roller.position.set(0, 0.16, length / 2 + 0.46)
  roller.name = 'intake-roller'
  intake.add(roller)
  rollers.push(roller)
  const armSpan = profile.id === '1023' || profile.id === '33' ? 0.95 : 0.72
  intake.add(box(0.12, 0.12, 0.78, accent, -armSpan, 0.36, length / 2 + 0.05))
  intake.add(box(0.12, 0.12, 0.78, accent, armSpan, 0.36, length / 2 + 0.05))
  if (profile.id === '33') {
    intake.add(box(1.8, 0.08, 0.18, 0xf0c419, 0, 0.18, length / 2 + 0.42))
  }
  root.add(intake)

  const canArm = new THREE.Group()
  canArm.name = 'canArm'
  const reach = profile.longCanArm ? 1.85 : profile.id === '1023' ? 1.35 : 1.15
  canArm.add(box(0.12, 0.12, reach, accent, 0.82, 1.15, 0.35))
  canArm.add(box(0.48, 0.08, 0.16, 0x333840, 0.82, 1.1, 0.35 + reach / 2))
  if (profile.id === '1023') canArm.add(box(0.1, 0.42, 0.1, 0xc62828, 0.82, 0.9, 0.35 + reach))
  root.add(canArm)

  const wrist = new THREE.Group()
  wrist.name = 'wrist'
  if (profile.canWrist) {
    wrist.add(box(0.16, 1.1, 0.16, 0xf4f1e8, 0, 1.7, 0.2))
    wrist.add(box(0.7, 0.1, 0.7, 0xd4a017, 0, 2.2, 0.55))
    wrist.add(box(0.12, 0.4, 0.12, accent, 0.28, 2.0, 0.55))
    wrist.add(box(0.12, 0.4, 0.12, accent, -0.28, 2.0, 0.55))
  }
  root.add(wrist)

  const burglar = new THREE.Group()
  burglar.name = 'burglar'
  if (profile.burglar) {
    if (profile.id === '1711') {
      burglar.add(box(0.1, 0.1, 1.7, 0xd0d4dc, -0.85, 1.55, 0.15))
      burglar.add(box(0.1, 0.1, 1.7, 0xd0d4dc, 0.85, 1.55, 0.15))
      burglar.add(box(0.28, 0.08, 0.18, accent, -0.85, 1.5, 1.05))
      burglar.add(box(0.28, 0.08, 0.18, accent, 0.85, 1.5, 1.05))
    } else if (profile.id === '548') {
      burglar.add(box(0.1, 0.1, 1.8, 0xe8ecf2, -0.7, 1.85, -0.2))
      burglar.add(box(0.1, 0.1, 1.8, 0xe8ecf2, 0.7, 1.85, -0.2))
      burglar.add(box(1.5, 0.08, 0.12, 0x1b1d22, 0, 1.85, 0.7))
    } else if (profile.id === '148') {
      burglar.add(box(0.08, 0.08, 1.9, 0xc62828, -0.55, 1.7, -0.35))
      burglar.add(box(0.08, 0.08, 1.9, 0xc62828, 0.55, 1.7, -0.35))
      burglar.add(box(0.22, 0.08, 0.22, 0xd0d4dc, -0.55, 1.65, 0.7))
      burglar.add(box(0.22, 0.08, 0.22, 0xd0d4dc, 0.55, 1.65, 0.7))
    } else {
      burglar.add(box(0.1, 0.1, 1.7, 0xd0d4dc, -0.9, 1.55, 0.2))
      burglar.add(box(0.28, 0.08, 0.18, accent, -0.9, 1.5, 1.05))
    }
    burglar.visible = false
  }
  root.add(burglar)

  if (profile.id === '548') {
    root.add(box(width * 0.7, 0.18, 0.5, 0xf4f6fb, 0, 0.72, -0.2))
  }
  if (profile.id === '118') {
    root.add(box(1.4, 0.16, 0.8, 0x1a1a1a, 0, 0.7, -0.15))
  }
  if (profile.id === '148') {
    root.add(box(1.6, 0.22, 0.7, 0x2a1010, 0, 0.72, -0.55))
  }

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

  return { root, elevator, intake, canArm, burglar, wrist, robin, wheels, rollers }
}

export function syncPieceMesh(mesh: THREE.Object3D, piece: Piece): void {
  mesh.position.set(piece.x, piece.y, piece.z)
  mesh.rotation.y = piece.yaw
  mesh.visible = true
}
