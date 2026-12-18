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
export const AUTO_SIZE = 6 + 2 * IN
export const AUTO_HALF = AUTO_SIZE / 2
export const PLATFORM_RAMP_FROM_LANDMARK = 3 + 3 * IN
export const LANDFILL_DEPTH = 4 + 3 * IN
export const STAGING_FROM_LANDMARK = 8 + 11 * IN
export const STAGING_L = 4
export const STAGING_W = 1 + 9 * IN
export const STAGING_GAP = 2 + 9 * IN
export const START_LINE_FROM_WALL = 2 + 4 * IN

export const AUTO_SECONDS = 15
export const TELEOP_SECONDS = 135
export const MATCH_SECONDS = AUTO_SECONDS + TELEOP_SECONDS

export const RED = 0xc62828
export const BLUE = 0x1565c0
export const CARPET_RED = 0x7a2428
export const CARPET_BLUE = 0x1e3a6e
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
    minX: -AUTO_HALF,
    maxX: AUTO_HALF,
    minZ: z - AUTO_HALF,
    maxZ: z + AUTO_HALF,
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

export function platformLayout(alliance: Alliance, side: -1 | 1) {
  const wallZ = alliance === 'red' ? -HALF_L : HALF_L
  const dir = alliance === 'red' ? 1 : -1
  const z0 = wallZ + dir * 0.55
  const z1 = z0 + dir * PLATFORM_L
  const inner = PLATFORM_RAMP_FROM_LANDMARK + RAMP_RUN
  const outer = inner + PLATFORM_W
  const minX = side < 0 ? -outer : inner
  const maxX = side < 0 ? -inner : outer
  return {
    minX,
    maxX,
    minZ: Math.min(z0, z1),
    maxZ: Math.max(z0, z1),
    innerX: side < 0 ? -inner : inner,
    outerX: side < 0 ? -outer : outer,
    backstopZ: alliance === 'red' ? Math.min(z0, z1) + 0.15 : Math.max(z0, z1) - 0.15,
    side,
  }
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
