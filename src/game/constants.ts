export const IN = 1 / 12

export const FIELD_W = 27
export const FIELD_L = 54
export const HALF_W = FIELD_W / 2
export const HALF_L = FIELD_L / 2

export const STEP_H = 6.25 * IN
export const STEP_W = 2 + 1 * IN
export const STEP_HALF = STEP_W / 2
export const STEP_LIP = 0.375 * IN

export const TOTE_L = 26.9 * IN
export const TOTE_W = 16.9 * IN
export const TOTE_H = 12.1 * IN

export const CAN_D = 21.9 * IN
export const CAN_R = CAN_D / 2
export const CAN_H = 28.8 * IN

export const LITTER_L = 4.75
export const LITTER_D = 2.6 * IN

export const PLATFORM_W = 1 + 8 * IN
export const PLATFORM_H = 2 * IN
export const PLATFORM_L = 15 + 7 * IN
export const RAMP_LEN = 7.125 * IN
export const RAMP_RUN = RAMP_LEN * Math.cos((16 * Math.PI) / 180)
export const BACKSTOP_H = 6.5
export const BACKSTOP_W = 1 + 5 * IN

export const LANDMARK_FROM_WALL = 13 + 7 * IN
export const AUTO_HALF_LEN = 3 + 1 * IN
export const AUTO_SIZE = 6 + 2 * IN
export const AUTO_HALF = AUTO_SIZE / 2
export const PLATFORM_RAMP_FROM_LANDMARK = 3 + 3 * IN
export const LANDFILL_DEPTH = 4 + 3 * IN
export const STAGING_FROM_LANDMARK = 8 + 11 * IN
export const STAGING_L = 4
export const STAGING_W = 1 + 9 * IN
export const STAGING_GAP = 2 + 9 * IN
export const START_LINE_FROM_WALL = 2 + 4 * IN

export const HP_PANEL = 3 + 7 * IN
export const HP_ANGLE = Math.PI / 4
export const HP_WALL_INSET = HP_PANEL * Math.cos(HP_ANGLE)
export const TOTE_CHUTE_W = 1 + 6.5 * IN
export const TOTE_CHUTE_H = 1 + 3.25 * IN
export const TOTE_CHUTE_BOTTOM = 1 + 6.5 * IN
export const LITTER_CHUTE = 6 * IN
export const LITTER_CHUTE_BOTTOM = 4.5

export const AUTO_SECONDS = 15
export const TELEOP_SECONDS = 135
export const MATCH_SECONDS = AUTO_SECONDS + TELEOP_SECONDS

export const RED = 0xc62828
export const BLUE = 0x1565c0
export const CARPET_RED = 0x8b2a2e
export const CARPET_BLUE = 0x1e3f78
export const GRAY_TOTE = 0x8d9198
export const YELLOW_TOTE = 0xf0c419
export const CAN_GREEN = 0x2f9e44
export const LITTER_GREEN = 0x3dcc5a

export type Alliance = 'red' | 'blue'

export function landmarkZ(alliance: Alliance): number {
  return alliance === 'red' ? -HALF_L + LANDMARK_FROM_WALL : HALF_L - LANDMARK_FROM_WALL
}

export function autoZone(alliance: Alliance): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const z = landmarkZ(alliance)
  return {
    minX: -HALF_W,
    maxX: HALF_W,
    minZ: z - AUTO_HALF_LEN,
    maxZ: z + AUTO_HALF_LEN,
  }
}

export function landfillZone(alliance: Alliance): { minX: number; maxX: number; minZ: number; maxZ: number } {
  if (alliance === 'red') {
    return { minX: -HALF_W, maxX: HALF_W, minZ: -STEP_HALF - LANDFILL_DEPTH, maxZ: -STEP_HALF }
  }
  return { minX: -HALF_W, maxX: HALF_W, minZ: STEP_HALF, maxZ: STEP_HALF + LANDFILL_DEPTH }
}

export function allianceSide(alliance: Alliance): { minZ: number; maxZ: number } {
  return alliance === 'red' ? { minZ: -HALF_L, maxZ: -STEP_HALF } : { minZ: STEP_HALF, maxZ: HALF_L }
}

export interface PlatformLayout {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  innerZ: number
  outerZ: number
  backstopX: number
  side: -1 | 1
  towardStep: boolean
}

export function platformLayout(alliance: Alliance, side: -1 | 1): PlatformLayout {
  const landmark = landmarkZ(alliance)
  const towardStep = alliance === 'red' ? side > 0 : side < 0
  const dir = alliance === 'red' ? 1 : -1
  const inner = landmark + (towardStep ? dir : -dir) * PLATFORM_RAMP_FROM_LANDMARK
  const outer = inner + (towardStep ? dir : -dir) * (RAMP_RUN + PLATFORM_W)
  const minZ = Math.min(inner, outer)
  const maxZ = Math.max(inner, outer)
  const margin = 0.28
  const minX = side < 0 ? -HALF_W + margin : HALF_W - margin - PLATFORM_L
  const maxX = side < 0 ? -HALF_W + margin + PLATFORM_L : HALF_W - margin
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    innerZ: inner,
    outerZ: outer,
    backstopX: side < 0 ? minX + 0.08 : maxX - 0.08,
    side,
    towardStep,
  }
}

export function stagingCenters(alliance: Alliance): { x: number; z: number }[] {
  const sign = alliance === 'red' ? -1 : 1
  const z = landmarkZ(alliance) + sign * STAGING_FROM_LANDMARK + sign * (STAGING_W / 2)
  const pitch = STAGING_L + STAGING_GAP
  return [-pitch, 0, pitch].map((x) => ({ x, z }))
}

export function hpChutePose(alliance: Alliance, side: -1 | 1): {
  x: number
  z: number
  yaw: number
  slideX: number
  slideZ: number
} {
  const wallZ = alliance === 'red' ? -HALF_L : HALF_L
  const inward = alliance === 'red' ? 1 : -1
  const x = side * (HALF_W - HP_WALL_INSET * 0.52)
  const z = wallZ + inward * HP_WALL_INSET * 0.52
  const yaw = side * (alliance === 'red' ? -HP_ANGLE : HP_ANGLE)
  const slideX = -side * Math.sin(HP_ANGLE)
  const slideZ = inward * Math.cos(HP_ANGLE)
  return { x, z, yaw, slideX, slideZ }
}

export function inRect(
  x: number,
  z: number,
  r: { minX: number; maxX: number; minZ: number; maxZ: number },
  pad = 0,
): boolean {
  return x >= r.minX + pad && x <= r.maxX - pad && z >= r.minZ + pad && z <= r.maxZ - pad
}

export function fullyInRect(
  x: number,
  z: number,
  halfX: number,
  halfZ: number,
  r: { minX: number; maxX: number; minZ: number; maxZ: number },
): boolean {
  return x - halfX >= r.minX && x + halfX <= r.maxX && z - halfZ >= r.minZ && z + halfZ <= r.maxZ
}
