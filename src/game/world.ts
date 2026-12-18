import {
  HALF_L,
  HALF_W,
  LITTER_D,
  PLATFORM_H,
  STEP_H,
  STEP_HALF,
  TOTE_H,
  TOTE_L,
  TOTE_W,
  platformLayout,
  stagingCenters,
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

  // Step: longer tote side parallel to the guardrail (yaw = 90°), cans between groups.
  const stepXs = [-11.15, -9.35, -7.55, -5.75, -3.95, -2.15, 2.15, 3.95, 5.75, 7.55, 9.35, 11.15]
  for (const x of stepXs) pieces.push(tote('gray', x, 0, STEP_H + 0.02, Math.PI / 2))
  for (const x of [-10.25, -4.55, 4.55, 10.25]) pieces.push(can(x, 0, STEP_H + 0.02))

  for (const alliance of ['red', 'blue'] as Alliance[]) {
    const sign = alliance === 'red' ? -1 : 1
    const landNear = sign * (STEP_HALF + 0.78)
    const landFar = sign * (STEP_HALF + 2.05)

    for (const side of [-1, 1] as const) {
      // Row closest to the step: short side parallel to the guardrail, so long side runs across the field.
      for (let i = 0; i < 5; i++) {
        const x = side * (HALF_W - TOTE_L / 2 - 0.2 - i * (TOTE_L + 0.08))
        pieces.push(tote('gray', x, landNear, 0.04, 0))
      }
      // Next rows: alternating orientation, justified to the guardrail.
      for (let i = 0; i < 9; i++) {
        const yaw = i % 2 === 0 ? Math.PI / 2 : 0
        const span = yaw === 0 ? TOTE_L : TOTE_W
        const x = side * (HALF_W - span / 2 - 0.2 - (i % 5) * (TOTE_L + 0.1))
        const z = landFar + sign * Math.floor(i / 5) * (TOTE_L + 0.12)
        pieces.push(tote('gray', x, z, 0.04, yaw))
      }
    }

    for (const slot of stagingCenters(alliance)) {
      // Container is always to the left of the yellow tote when viewed from the alliance station.
      const left = alliance === 'red' ? -1 : 1
      pieces.push(can(slot.x + left * 0.55, slot.z, 0))
      pieces.push(tote('yellow', slot.x - left * 0.5, slot.z, 0, Math.PI / 2, alliance))
    }

    // Alliance-station stacks sit behind the wall; they are visual until HP-fed.
    for (let i = 0; i < 10; i++) {
      const x = -6.2 + (i % 5) * 3.1
      const z = sign * (HALF_L + 1.7 + Math.floor(i / 5) * 1.7)
      pieces.push(...stackGray(x, z, 3, 0))
    }

    for (let i = 0; i < 10; i++) {
      const x = -2.2 + (i % 5) * 1.1
      const z = sign * (HALF_L + 2.5)
      pieces.push(litter(alliance, x, z))
    }
  }

  return pieces
}

export function surfaceY(x: number, z: number, alliance: Alliance = 'red'): number {
  if (Math.abs(z) <= STEP_HALF) return STEP_H
  for (const owner of ['red', 'blue'] as Alliance[]) {
    for (const side of [-1, 1] as const) {
      const p = platformLayout(owner, side)
      if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) return PLATFORM_H
    }
  }
  void alliance
  return 0
}

export function onAnyPlatform(x: number, z: number): boolean {
  return surfaceY(x, z) >= PLATFORM_H - 0.001
}
