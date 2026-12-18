import {
  HALF_L,
  HALF_W,
  LITTER_D,
  PLATFORM_H,
  STEP_H,
  STEP_HALF,
  TOTE_H,
  landmarkZ,
  platformLayout,
  type Alliance,
} from './constants'
import type { Piece } from './types'

let nextId = 1
function id(prefix: string): string {
  nextId += 1
  return `${prefix}-${nextId}`
}

export function resetIds(): void {
  nextId = 1
}

function tote(kind: 'gray' | 'yellow', x: number, z: number, y: number, yaw = 0, alliance?: Alliance): Piece {
  return {
    id: id(kind),
    kind,
    alliance,
    x,
    y,
    z,
    yaw,
    held: false,
    supportId: null,
    onPlatform: false,
    onStep: Math.abs(z) <= STEP_HALF + 0.05,
  }
}

function can(x: number, z: number, y: number): Piece {
  return {
    id: id('can'),
    kind: 'can',
    x,
    y,
    z,
    yaw: 0,
    held: false,
    supportId: null,
    onPlatform: false,
    onStep: Math.abs(z) <= STEP_HALF + 0.2,
  }
}

function litter(alliance: Alliance, x: number, z: number): Piece {
  return {
    id: id('litter'),
    kind: 'litter',
    alliance,
    x,
    y: LITTER_D / 2,
    z,
    yaw: Math.PI / 2,
    held: false,
    supportId: null,
    onPlatform: false,
    onStep: false,
  }
}

function stackGray(x: number, z: number, count: number, baseY: number): Piece[] {
  const pieces: Piece[] = []
  let support: string | null = null
  for (let i = 0; i < count; i++) {
    const p = tote('gray', x, z, baseY + i * TOTE_H)
    p.supportId = support
    pieces.push(p)
    support = p.id
  }
  return pieces
}

export function createMatchPieces(): Piece[] {
  resetIds()
  const pieces: Piece[] = []

  const stepXs = [-11.2, -9.3, -7.4, -5.5, -3.6, -1.7, 1.7, 3.6, 5.5, 7.4, 9.3, 11.2]
  for (const x of stepXs) pieces.push(tote('gray', x, 0, STEP_H, 0))
  for (const x of [-10.25, -4.55, 4.55, 10.25]) pieces.push(can(x, 0, STEP_H))

  for (const alliance of ['red', 'blue'] as Alliance[]) {
    const sign = alliance === 'red' ? -1 : 1
    const landNear = sign * (STEP_HALF + 0.85)
    const landFar = sign * (STEP_HALF + 2.15)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = side * (HALF_W - 1.3 - i * 1.55)
        pieces.push(tote('gray', x, landNear, 0, Math.PI / 2))
      }
      for (let i = 0; i < 9; i++) {
        const x = side * (HALF_W - 1.3 - (i % 5) * 1.55)
        const z = landFar + sign * Math.floor(i / 5) * 1.5
        pieces.push(tote('gray', x, z, 0, i % 2 === 0 ? 0 : Math.PI / 2))
      }
    }

    const stageZ = landmarkZ(alliance) + sign * (8 + 11 / 12) + sign * -2
    for (const cx of [-4.5, 0, 4.5]) {
      pieces.push(can(cx - 0.45, stageZ, 0))
      pieces.push(tote('yellow', cx + 0.4, stageZ, 0, 0, alliance))
    }

    for (let i = 0; i < 10; i++) {
      const x = -6 + (i % 5) * 3
      const z = sign * (HALF_L + 1.6 + Math.floor(i / 5) * 1.6)
      pieces.push(...stackGray(x, z, 3, 0))
    }

    for (let i = 0; i < 10; i++) {
      const x = -2.2 + (i % 5) * 1.1
      const z = sign * (HALF_L + 2.4)
      pieces.push(litter(alliance, x, z))
    }
  }

  return pieces
}

export function surfaceY(x: number, z: number, alliance: Alliance = 'red'): number {
  if (Math.abs(z) <= STEP_HALF) return STEP_H
  for (const side of [-1, 1] as const) {
    const p = platformLayout(alliance, side)
    if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) return PLATFORM_H
    const other = platformLayout(alliance === 'red' ? 'blue' : 'red', side)
    if (x >= other.minX && x <= other.maxX && z >= other.minZ && z <= other.maxZ) return PLATFORM_H
  }
  return 0
}


