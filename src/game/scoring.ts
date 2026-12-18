import {
  BACKSTOP_H,
  CAN_H,
  CAN_R,
  HALF_L,
  STEP_HALF,
  TOTE_H,
  TOTE_L,
  TOTE_W,
  allianceSide,
  autoZone,
  fullyInRect,
  inRect,
  landfillZone,
  platformLayout,
  type Alliance,
} from './constants'
import type { Piece, ScoreBreakdown } from './types'

export function emptyScore(): ScoreBreakdown {
  return {
    robotSet: 0,
    toteSet: 0,
    containerSet: 0,
    stackedToteSet: 0,
    grayTotes: 0,
    grayToteCount: 0,
    containers: 0,
    containerDetails: [],
    litterInCan: 0,
    litterInCanCount: 0,
    litterLandfill: 0,
    litterLandfillCount: 0,
    unprocessed: 0,
    unprocessedCount: 0,
    coopSet: 0,
    coopStack: 0,
    autoTotal: 0,
    teleopTotal: 0,
    total: 0,
  }
}

function toteHalf(piece: Piece): { hx: number; hz: number } {
  const c = Math.abs(Math.cos(piece.yaw))
  const s = Math.abs(Math.sin(piece.yaw))
  return {
    hx: (TOTE_L * c + TOTE_W * s) / 2,
    hz: (TOTE_L * s + TOTE_W * c) / 2,
  }
}

function onAlliancePlatform(piece: Piece, alliance: Alliance): boolean {
  if (piece.held) return false
  for (const side of [-1, 1] as const) {
    const p = platformLayout(alliance, side)
    const { hx, hz } = piece.kind === 'can' ? { hx: CAN_R, hz: CAN_R } : toteHalf(piece)
    if (fullyInRect(piece.x, piece.z, hx * 0.55, hz * 0.55, p)) return true
    if (inRect(piece.x, piece.z, p, -0.08) && piece.y >= 0.08) return true
  }
  return false
}

function stackBelow(pieces: Piece[], top: Piece): Piece[] {
  const chain: Piece[] = []
  let current: Piece | undefined = top
  const guard = new Set<string>()
  while (current?.supportId && !guard.has(current.supportId)) {
    guard.add(current.supportId)
    const support = pieces.find((p) => p.id === current?.supportId)
    if (!support) break
    chain.push(support)
    current = support
  }
  return chain
}

function yellowSupportedByStep(piece: Piece, pieces: Piece[]): boolean {
  if (piece.kind !== 'yellow' || piece.held) return false
  if (piece.onStep && Math.abs(piece.z) <= STEP_HALF + 0.15) return true
  const below = stackBelow(pieces, piece)
  return below.some((p) => p.onStep || Math.abs(p.z) <= STEP_HALF + 0.2)
}

export function scoreAlliance(
  alliance: Alliance,
  pieces: Piece[],
  robot: { x: number; z: number; radius: number },
  period: 'auto' | 'teleop' | 'practice' | 'results',
  coop: 'none' | 'set' | 'stack',
  autoLocked: ScoreBreakdown | null,
): ScoreBreakdown {
  const score = emptyScore()
  const zone = autoZone(alliance)
  const yellows = pieces.filter((p) => p.kind === 'yellow' && belongsToAlliance(p, alliance, pieces))
  const cans = pieces.filter((p) => p.kind === 'can')

  const robotInAuto = fullyInRect(robot.x, robot.z, robot.radius * 0.85, robot.radius * 0.85, zone)
  if (robotInAuto) score.robotSet = 4

  const yellowsInAuto = yellows.filter((p) => {
    const { hx, hz } = toteHalf(p)
    return !p.held && fullyInRect(p.x, p.z, hx * 0.7, hz * 0.7, zone)
  })
  const stackedYellow =
    yellowsInAuto.length === 3 &&
    yellows.every((p) => !p.held) &&
    isSingleColumn(yellows) &&
    yellows.every((p) => {
      const { hx, hz } = toteHalf(p)
      return fullyInRect(p.x, p.z, hx * 0.65, hz * 0.65, zone)
    }) &&
    yellows.some((p) => !p.supportId && p.y < TOTE_H + 0.2) &&
    Math.hypot(robot.x - yellows[0].x, robot.z - yellows[0].z) > robot.radius + 1.1

  if (stackedYellow) score.stackedToteSet = 20
  else if (yellowsInAuto.length === 3 && yellows.every((p) => !p.supportId || p.y < TOTE_H + 0.15)) {
    score.toteSet = 6
  }

  const cansInAuto = cans.filter((p) => !p.held && fullyInRect(p.x, p.z, CAN_R * 0.7, CAN_R * 0.7, zone))
  if (cansInAuto.length >= 3) score.containerSet = 8

  score.autoTotal = score.robotSet + score.toteSet + score.containerSet + score.stackedToteSet

  if (period === 'auto') {
    score.total = score.autoTotal
    return score
  }

  if (autoLocked) {
    score.robotSet = autoLocked.robotSet
    score.toteSet = autoLocked.toteSet
    score.containerSet = autoLocked.containerSet
    score.stackedToteSet = autoLocked.stackedToteSet
    score.autoTotal = autoLocked.autoTotal
  }

  const scoredGrays = pieces.filter((p) => p.kind === 'gray' && onAlliancePlatform(p, alliance) && p.y < BACKSTOP_H)
  score.grayToteCount = scoredGrays.length
  score.grayTotes = scoredGrays.length * 2

  for (const can of cans) {
    if (can.held) continue
    const below = stackBelow(pieces, can)
    const graySupports = below.filter((p) => p.kind === 'gray')
    if (graySupports.length === 0) continue
    const base = graySupports[graySupports.length - 1]
    if (!onAlliancePlatform(base, alliance) && !graySupports.every((g) => onAlliancePlatform(g, alliance))) continue
    if (!graySupports.every((g) => scoredGrays.some((s) => s.id === g.id))) continue
    const level = Math.max(1, Math.min(6, graySupports.length))
    const points = level * 4
    score.containers += points
    score.containerDetails.push({ level, points })

    const litter = pieces.find(
      (p) =>
        p.kind === 'litter' &&
        !p.held &&
        (p.supportId === can.id || (Math.hypot(p.x - can.x, p.z - can.z) < CAN_R && p.y > can.y + CAN_H * 0.35)),
    )
    if (litter) {
      score.litterInCan += 6
      score.litterInCanCount += 1
    }
  }

  const landfill = landfillZone(alliance)
  for (const litter of pieces.filter((p) => p.kind === 'litter' && !p.held)) {
    const inOwnLandfill =
      inRect(litter.x, litter.z, landfill, 0.05) && Math.abs(litter.z) > STEP_HALF + 0.1
    if (inOwnLandfill) {
      score.litterLandfill += 1
      score.litterLandfillCount += 1
      continue
    }
    const opp: Alliance = alliance === 'red' ? 'blue' : 'red'
    const oppSide = allianceSide(opp)
    const onOpp =
      litter.alliance === alliance &&
      litter.z >= oppSide.minZ &&
      litter.z <= oppSide.maxZ &&
      Math.abs(litter.x) < HALF_L
    const oppLandfill = landfillZone(opp)
    const inOppLandfill = inRect(litter.x, litter.z, oppLandfill, 0)
    const inOppCan = pieces.some(
      (c) => c.kind === 'can' && Math.hypot(litter.x - c.x, litter.z - c.z) < CAN_R && litter.supportId === c.id,
    )
    if (onOpp && !inOppLandfill && !inOppCan) {
      score.unprocessed += 4
      score.unprocessedCount += 1
    }
  }

  if (coop === 'stack') score.coopStack = 40
  else if (coop === 'set') score.coopSet = 20

  score.teleopTotal =
    score.grayTotes +
    score.containers +
    score.litterInCan +
    score.litterLandfill +
    score.unprocessed +
    score.coopSet +
    score.coopStack
  score.total = score.autoTotal + score.teleopTotal
  return score
}

function belongsToAlliance(piece: Piece, alliance: Alliance, pieces: Piece[]): boolean {
  if (piece.kind !== 'yellow') return true
  if (piece.alliance) return piece.alliance === alliance
  const side = allianceSide(alliance)
  if (piece.z >= side.minZ && piece.z <= side.maxZ) return true
  if (piece.supportId) {
    const support = pieces.find((p) => p.id === piece.supportId)
    if (support) return belongsToAlliance(support, alliance, pieces)
  }
  return alliance === 'red' ? piece.z < 0 : piece.z > 0
}

function isSingleColumn(totes: Piece[]): boolean {
  if (totes.length < 2) return totes.length === 1
  const xs = totes.map((t) => t.x)
  const zs = totes.map((t) => t.z)
  const dx = Math.max(...xs) - Math.min(...xs)
  const dz = Math.max(...zs) - Math.min(...zs)
  if (dx > 0.7 || dz > 0.7) return false
  const ids = new Set(totes.map((t) => t.id))
  const supported = totes.filter((t) => t.supportId && ids.has(t.supportId)).length
  return supported === totes.length - 1
}

export function evaluateCoop(pieces: Piece[], robotTouching: boolean, stackTimer: number): {
  state: 'none' | 'set' | 'stack'
  timer: number
} {
  const yellows = pieces.filter((p) => yellowSupportedByStep(p, pieces))
  if (yellows.length < 4) return { state: 'none', timer: 0 }
  const stacked = isSingleColumn(yellows) && yellows.length >= 4
  if (stacked && !robotTouching) {
    const timer = stackTimer + 1
    if (timer >= 180) return { state: 'stack', timer }
    return { state: 'set', timer }
  }
  return { state: 'set', timer: 0 }
}
