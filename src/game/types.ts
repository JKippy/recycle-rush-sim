import type { Alliance } from './constants'

export type RobotId = '548' | '1023' | '1711' | '33' | '118' | '148'
export type PieceKind = 'gray' | 'yellow' | 'can' | 'litter'
export type CameraMode = 'overhead' | 'chase' | 'station'
export type MatchMode = 'match' | 'practice'
export type Period = 'menu' | 'countdown' | 'auto' | 'transition' | 'teleop' | 'results' | 'practice'
export type Screen = 'title' | 'picker' | 'play'

export interface RobotStats {
  speed: number
  agility: number
  lift: number
  stack: number
  special: number
}

export interface RobotProfile {
  id: RobotId
  team: string
  name: string
  shortName: string
  bio: string
  colors: {
    chassis: number
    accent: number
    bumper: number
    number: string
  }
  drive: 'hdrive' | 'mecanum' | 'omni' | 'westcoast' | 'tank'
  maxTotes: number
  maxSpeed: number
  strafeScale: number
  turnSpeed: number
  accel: number
  liftSpeed: number
  intakeRange: number
  canRange: number
  burglar: boolean
  burglarSpeed: number
  autoStack: boolean
  robin: boolean
  canWrist: boolean
  longCanArm: boolean
  stats: RobotStats
  specialLabel: string
}

export interface Piece {
  id: string
  kind: PieceKind
  alliance?: Alliance
  x: number
  y: number
  z: number
  yaw: number
  held: boolean
  supportId: string | null
  onPlatform: boolean
  onStep: boolean
}

export interface ScoreBreakdown {
  robotSet: number
  toteSet: number
  containerSet: number
  stackedToteSet: number
  grayTotes: number
  grayToteCount: number
  containers: number
  containerDetails: { level: number; points: number }[]
  litterInCan: number
  litterInCanCount: number
  litterLandfill: number
  litterLandfillCount: number
  unprocessed: number
  unprocessedCount: number
  coopSet: number
  coopStack: number
  autoTotal: number
  teleopTotal: number
  total: number
}

export interface HudState {
  screen: Screen
  period: Period
  mode: MatchMode
  robotId: RobotId
  camera: CameraMode
  paused: boolean
  countdown: number
  timeLeft: number
  redScore: number
  blueScore: number
  heldTotes: number
  heldCan: boolean
  heldLitter: boolean
  stackHeight: number
  maxStack: number
  coop: 'none' | 'set' | 'stack'
  message: string
  red: ScoreBreakdown
  blue: ScoreBreakdown
  hpTotes: number
  hpLitter: number
  nearHp: boolean
  landscapeHint: boolean
  cameraLabel: string
  hint: string
  canIntake: boolean
  canScore: boolean
  canGrabCan: boolean
  canLitter: boolean
  canBurglar: boolean
  canHp: boolean
}

export interface InputState {
  driveX: number
  driveZ: number
  turn: number
  intake: boolean
  stack: boolean
  lower: boolean
  can: boolean
  litter: boolean
  burglar: boolean
  hp: boolean
  camera: boolean
  reset: boolean
  pause: boolean
}

export interface TestApi {
  ready: boolean
  selectRobot: (id: RobotId) => void
  startPractice: () => void
  startMatch: () => void
  getHud: () => HudState
  snapshot: () => unknown
  drive: (x: number, z: number, turn: number) => void
  press: (action: keyof InputState) => void
  teleport: (x: number, z: number, yaw?: number) => void
  scoreCycle: () => { ok: boolean; score: number; held: number; message: string }
  listRobots: () => RobotId[]
  setCamera: (mode: CameraMode) => void
  errors: string[]
}
