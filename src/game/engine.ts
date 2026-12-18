import * as THREE from 'three'
import {
  AUTO_SECONDS,
  CAN_H,
  HALF_L,
  LITTER_D,
  PLATFORM_H,
  STEP_H,
  STEP_HALF,
  TELEOP_SECONDS,
  TOTE_H,
  hpChutePose,
  inRect,
  platformLayout,
} from './constants'
import { buildField, buildPieceMesh, buildRobotMesh, syncPieceMesh, type RobotRig } from './meshes'
import { PhysicsSim } from './physics'
import { ROBOT_BY_ID, ROBOTS } from './robots'
import { evaluateCoop, scoreAlliance } from './scoring'
import type {
  CameraMode,
  HudState,
  InputState,
  MatchMode,
  Period,
  Piece,
  RobotId,
  ScoreBreakdown,
  Screen,
  TestApi,
} from './types'
import { createMatchPieces, surfaceY } from './world'

const ROBOT_R = 1.2

function emptyInput(): InputState {
  return {
    driveX: 0,
    driveZ: 0,
    turn: 0,
    intake: false,
    stack: false,
    lower: false,
    can: false,
    litter: false,
    burglar: false,
    hp: false,
    camera: false,
    reset: false,
    pause: false,
  }
}

export interface EngineCallbacks {
  onHud: (hud: HudState) => void
}

export class RecycleEngine {
  readonly canvas: HTMLCanvasElement
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private clock = new THREE.Clock()
  private raf = 0
  private disposed = false
  private callbacks: EngineCallbacks
  private physics = new PhysicsSim()

  private pieces: Piece[] = []
  private pieceMeshes = new Map<string, THREE.Group>()
  private rig: RobotRig | null = null
  private robotId: RobotId = '1023'
  private robot = { x: 0, z: -25.1, yaw: 0, vx: 0, vz: 0, y: 0 }
  private held: string[] = []
  private elevator = 0.4
  private intakeAnim = 0
  private burglarAnim = 0
  private canArmAnim = 0

  private screen: Screen = 'title'
  private period: Period = 'menu'
  private mode: MatchMode = 'practice'
  private cameraMode: CameraMode = 'overhead'
  private paused = false
  private countdown = 3
  private timeLeft = TELEOP_SECONDS
  private autoScore: ScoreBreakdown | null = null
  private coop: 'none' | 'set' | 'stack' = 'none'
  private coopTimer = 0
  private message = ''
  private messageT = 0
  private hpTotes = 30
  private hpLitter = 10
  private robinStack: string[] = []
  private robinTimer = 0
  private blueHelperT = 0

  private keys = new Set<string>()
  private touch = emptyInput()
  private prev = emptyInput()
  private injected = emptyInput()
  private injectedDrive = false
  private hudAcc = 0
  private errors: string[] = []
  private camForward = new THREE.Vector3(0, 0, 1)
  private camRight = new THREE.Vector3(1, 0, 0)

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas
    this.callbacks = callbacks
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setClearColor(0x0b0d12, 1)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.outputColorSpace = THREE.SRGBColorSpace

    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.Fog(0x0b0d12, 70, 120)
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.1, 160)
    this.camera.position.set(18, 28, -36)

    const hemi = new THREE.HemisphereLight(0xf2f6ff, 0x5a4034, 1.35)
    this.scene.add(hemi)
    const sun = new THREE.DirectionalLight(0xfff4e0, 1.7)
    sun.position.set(12, 28, -10)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.left = -30
    sun.shadow.camera.right = 30
    sun.shadow.camera.top = 34
    sun.shadow.camera.bottom = -34
    this.scene.add(sun)
    const fill = new THREE.DirectionalLight(0x88aaff, 0.28)
    fill.position.set(-16, 12, 18)
    this.scene.add(fill)

    this.scene.add(buildField())
    this.bind()
    this.resize()
    this.resetWorld()
    this.installTestApi()
    this.loop()
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.resize)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.renderer.dispose()
    if (window.__rr) delete window.__rr
  }

  setScreen(screen: Screen): void {
    this.screen = screen
    if (screen !== 'play') {
      this.period = 'menu'
      this.paused = false
    }
    this.emitHud()
  }

  setRobot(id: RobotId): void {
    this.robotId = id
    this.rebuildRobot()
    this.emitHud()
  }

  setCamera(mode: CameraMode): void {
    this.cameraMode = mode
    this.emitHud()
  }

  setTouch(partial: Partial<InputState>): void {
    this.touch = { ...this.touch, ...partial }
  }

  pulse(action: keyof InputState): void {
    this.injected[action] = true as never
  }

  startPractice(): void {
    this.mode = 'practice'
    this.screen = 'play'
    this.period = 'practice'
    this.paused = false
    this.resetWorld()
    this.flash('Free practice — R resets')
    this.emitHud()
  }

  startMatch(): void {
    this.mode = 'match'
    this.screen = 'play'
    this.period = 'countdown'
    this.countdown = 3
    this.timeLeft = 3
    this.paused = false
    this.autoScore = null
    this.coop = 'none'
    this.coopTimer = 0
    this.resetWorld()
    this.flash('Match starting')
    this.emitHud()
  }

  resetWorld(): void {
    this.clearPieces()
    this.physics = new PhysicsSim()
    this.pieces = createMatchPieces()
    for (const piece of this.pieces) {
      const mesh = buildPieceMesh(piece)
      this.scene.add(mesh)
      this.pieceMeshes.set(piece.id, mesh)
      syncPieceMesh(mesh, piece)
    }
    this.held = []
    this.robinStack = []
    this.robinTimer = 0
    this.hpTotes = 30
    this.hpLitter = 10
    this.robot = { x: 0, z: -25.1, yaw: 0, vx: 0, vz: 0, y: 0 }
    this.physics.resetRobot(0, -25.1, 0)
    this.elevator = 0.4
    this.blueHelperT = 0
    this.rebuildRobot()
    this.physics.syncPieces(this.pieces)
    this.syncMeshes()
  }

  getHud(): HudState {
    const red = this.currentScore('red')
    const blue = this.currentScore('blue')
    const hints = this.actionHints()
    return {
      screen: this.screen,
      period: this.period,
      mode: this.mode,
      robotId: this.robotId,
      camera: this.cameraMode,
      paused: this.paused,
      countdown: this.countdown,
      timeLeft: this.timeLeft,
      redScore: red.total,
      blueScore: blue.total,
      heldTotes: this.held.filter((id) => this.piece(id)?.kind === 'gray' || this.piece(id)?.kind === 'yellow').length,
      heldCan: this.held.some((id) => this.piece(id)?.kind === 'can'),
      heldLitter: this.held.some((id) => this.piece(id)?.kind === 'litter'),
      stackHeight: this.held.filter((id) => {
        const k = this.piece(id)?.kind
        return k === 'gray' || k === 'yellow'
      }).length,
      maxStack: ROBOT_BY_ID[this.robotId].maxTotes,
      coop: this.coop,
      message: this.messageT > 0 ? this.message : '',
      red,
      blue,
      hpTotes: this.hpTotes,
      hpLitter: this.hpLitter,
      nearHp: this.nearHp(),
      landscapeHint: window.innerHeight > window.innerWidth && window.innerWidth < 900,
      cameraLabel: this.cameraMode === 'overhead' ? 'Overhead' : this.cameraMode === 'chase' ? 'Chase' : 'Station',
      hint: hints.hint,
      canIntake: hints.canIntake,
      canScore: hints.canScore,
      canGrabCan: hints.canGrabCan,
      canLitter: hints.canLitter,
      canBurglar: hints.canBurglar,
      canHp: hints.canHp,
    }
  }

  private currentScore(alliance: 'red' | 'blue'): ScoreBreakdown {
    const period = this.period === 'auto' || this.period === 'countdown' ? 'auto' : this.period === 'practice' ? 'practice' : 'teleop'
    return scoreAlliance(
      alliance,
      this.pieces,
      { x: this.robot.x, z: this.robot.z, radius: ROBOT_R },
      period === 'auto' ? 'auto' : period,
      this.coop,
      alliance === 'red' ? this.autoScore : this.autoScore,
    )
  }

  private bind(): void {
    window.addEventListener('resize', this.resize)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.errors.push('webglcontextlost')
    })
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.errors = this.errors.filter((msg) => msg !== 'webglcontextlost')
      this.resize()
    })
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return
    this.keys.add(e.code)
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
  }

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code)
  }

  private resize = (): void => {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    const mobile = Math.min(w, h) < 700
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / Math.max(1, h)
    this.camera.updateProjectionMatrix()
  }

  private loop = (): void => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const raw = Math.min(0.1, this.clock.getDelta())
    try {
      this.updateCamera(raw)
      if (this.screen === 'play' && !this.paused) {
        let remaining = raw
        while (remaining > 0) {
          const step = Math.min(1 / 60, remaining)
          this.update(step)
          remaining -= step
        }
      }
      this.renderer.render(this.scene, this.camera)
    } catch (err) {
      this.errors.push(err instanceof Error ? err.message : String(err))
    }
    this.hudAcc += raw
    if (this.hudAcc > 0.08) {
      this.hudAcc = 0
      if (this.messageT > 0) this.messageT -= 0.08
      this.emitHud()
    }
  }

  private emitHud(): void {
    this.callbacks.onHud(this.getHud())
  }

  private update(dt: number): void {
    this.advanceMatch(dt)
    if (this.period === 'countdown' || this.period === 'results') {
      this.syncHeld()
      this.syncMeshes()
      return
    }
    const input = this.readInput()
    this.handleEdges(input)
    this.driveRobot(input, dt)
    this.physics.step(dt)
    this.pullPhysics()
    this.animateRobot(input, dt)
    this.updateRobin(dt)
    this.updateBlueHelper(dt)
    this.updateCoop(dt)
    this.syncHeld()
    this.syncMeshes()
    this.prev = input
    const heldDrive = this.injectedDrive
    const driveX = this.injected.driveX
    const driveZ = this.injected.driveZ
    const turn = this.injected.turn
    this.injected = emptyInput()
    this.injectedDrive = heldDrive
    this.injected.driveX = driveX
    this.injected.driveZ = driveZ
    this.injected.turn = turn
  }

  private advanceMatch(dt: number): void {
    if (this.mode !== 'match') return
    if (this.period === 'countdown') {
      this.timeLeft -= dt
      this.countdown = Math.max(0, Math.ceil(this.timeLeft))
      if (this.timeLeft <= 0) {
        this.period = 'auto'
        this.timeLeft = AUTO_SECONDS
        this.flash('AUTO')
      }
    } else if (this.period === 'auto') {
      this.timeLeft -= dt
      if (this.timeLeft <= 0) {
        this.autoScore = scoreAlliance('red', this.pieces, { x: this.robot.x, z: this.robot.z, radius: ROBOT_R }, 'auto', 'none', null)
        this.period = 'transition'
        this.timeLeft = 1.2
        this.flash(`Auto ${this.autoScore.autoTotal}`)
      }
    } else if (this.period === 'transition') {
      this.timeLeft -= dt
      if (this.timeLeft <= 0) {
        this.period = 'teleop'
        this.timeLeft = TELEOP_SECONDS
        this.flash('TELEOP')
      }
    } else if (this.period === 'teleop') {
      this.timeLeft -= dt
      if (this.timeLeft <= 0) {
        this.period = 'results'
        this.timeLeft = 0
        this.flash('Match over')
      }
    }
  }

  private readInput(): InputState {
    const k = this.keys
    const gp = navigator.getGamepads?.()[0]
    const input = emptyInput()
    const left = k.has('KeyA') || k.has('ArrowLeft')
    const right = k.has('KeyD') || k.has('ArrowRight')
    const up = k.has('KeyW')
    const down = k.has('KeyS')
    input.driveX = (right ? 1 : 0) - (left ? 1 : 0)
    input.driveZ = (up ? 1 : 0) - (down ? 1 : 0)
    input.turn = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0)
    input.intake = k.has('Space')
    input.stack = k.has('KeyF') || k.has('ArrowUp')
    input.lower = k.has('ArrowDown')
    input.can = k.has('KeyC')
    input.litter = k.has('KeyL')
    input.burglar = k.has('KeyB')
    input.hp = k.has('KeyH')
    input.camera = k.has('KeyV')
    input.reset = k.has('KeyR')
    input.pause = k.has('Escape') || k.has('KeyP')

    if (gp) {
      const ax = gp.axes[0] ?? 0
      const ay = gp.axes[1] ?? 0
      const rx = gp.axes[2] ?? 0
      if (Math.abs(ax) > 0.12) input.driveX = ax
      if (Math.abs(ay) > 0.12) input.driveZ = -ay
      if (Math.abs(rx) > 0.12) input.turn = rx
      if (gp.buttons[0]?.pressed) input.intake = true
      if (gp.buttons[1]?.pressed) input.can = true
      if (gp.buttons[2]?.pressed) input.litter = true
      if (gp.buttons[3]?.pressed) input.burglar = true
      if (gp.buttons[5]?.pressed) input.stack = true
      if (gp.buttons[4]?.pressed) input.hp = true
      if (gp.buttons[9]?.pressed) input.pause = true
    }

    input.driveX += this.touch.driveX
    input.driveZ += this.touch.driveZ
    input.turn += this.touch.turn
    input.intake = input.intake || this.touch.intake
    input.stack = input.stack || this.touch.stack
    input.lower = input.lower || this.touch.lower
    input.can = input.can || this.touch.can
    input.litter = input.litter || this.touch.litter
    input.burglar = input.burglar || this.touch.burglar
    input.hp = input.hp || this.touch.hp
    input.camera = input.camera || this.touch.camera
    input.reset = input.reset || this.touch.reset
    input.pause = input.pause || this.touch.pause

    if (this.injected.intake) input.intake = true
    if (this.injected.stack) input.stack = true
    if (this.injected.can) input.can = true
    if (this.injected.litter) input.litter = true
    if (this.injected.burglar) input.burglar = true
    if (this.injected.hp) input.hp = true
    if (this.injected.camera) input.camera = true
    if (this.injected.reset) input.reset = true
    if (this.injected.pause) input.pause = true
    if (this.injectedDrive) {
      input.driveX = this.injected.driveX
      input.driveZ = this.injected.driveZ
      input.turn = this.injected.turn
    }

    input.driveX = THREE.MathUtils.clamp(input.driveX, -1, 1)
    input.driveZ = THREE.MathUtils.clamp(input.driveZ, -1, 1)
    input.turn = THREE.MathUtils.clamp(input.turn, -1, 1)
    return input
  }

  private pressed(now: boolean, was: boolean): boolean {
    return now && !was
  }

  private handleEdges(input: InputState): void {
    if (this.pressed(input.pause, this.prev.pause)) {
      this.paused = !this.paused
      this.touch.pause = false
    }
    if (this.pressed(input.camera, this.prev.camera)) {
      this.cameraMode = this.cameraMode === 'overhead' ? 'chase' : this.cameraMode === 'chase' ? 'station' : 'overhead'
      this.touch.camera = false
      this.flash(this.cameraMode === 'overhead' ? 'Overhead cam' : this.cameraMode === 'chase' ? 'Chase cam' : 'Driver station')
    }
    if (this.pressed(input.reset, this.prev.reset) && this.mode === 'practice') {
      this.resetWorld()
      this.flash('Field reset')
    }
    if (this.pressed(input.intake, this.prev.intake)) this.tryIntake()
    if (this.pressed(input.stack, this.prev.stack)) this.tryDeposit()
    if (this.pressed(input.can, this.prev.can)) this.tryCan()
    if (this.pressed(input.litter, this.prev.litter)) this.tryLitter()
    if (this.pressed(input.burglar, this.prev.burglar)) this.tryBurglar()
    if (this.pressed(input.hp, this.prev.hp)) this.tryHp()

    const profile = ROBOT_BY_ID[this.robotId]
    if (profile.autoStack && input.intake && !this.held.some((id) => this.piece(id)?.kind === 'can')) {
      this.tryIntake()
    }
  }

  private cameraBasis(): void {
    const forward = new THREE.Vector3()
    this.camera.getWorldDirection(forward)
    forward.y = 0
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, 1)
    forward.normalize()
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()
    this.camForward.copy(forward)
    this.camRight.copy(right)
  }

  private driveRobot(input: InputState, dt: number): void {
    const p = ROBOT_BY_ID[this.robotId]
    const loaded = this.held.length
    const speed = p.maxSpeed * (loaded >= 5 ? 0.86 : 1) * (p.id === '33' && loaded >= 5 ? 0.92 : 1)
    this.cameraBasis()
    const strafe = p.strafeScale
    const wishX = (this.camForward.x * input.driveZ + this.camRight.x * input.driveX * strafe) * speed
    const wishZ = (this.camForward.z * input.driveZ + this.camRight.z * input.driveX * strafe) * speed
    const grip = p.drive === 'tank' ? 0.92 : p.drive === 'westcoast' ? 0.8 : p.drive === 'omni' ? 0.7 : 0.62
    const turnSign = this.cameraMode === 'chase' ? 1 : 1
    this.physics.driveRobot(wishX, wishZ, input.turn * turnSign, dt, Math.max(8, p.accel * 0.45), grip, p.turnSpeed)
    const pose = this.physics.robotPose()
    this.robot.x = pose.x
    this.robot.z = pose.z
    this.robot.y = pose.y
    this.robot.yaw = pose.yaw
    this.robot.vx = pose.vx
    this.robot.vz = pose.vz
  }

  private pullPhysics(): void {
    this.physics.syncPieces(this.pieces)
    this.physics.pullPieces(this.pieces)
    this.refreshSupports()
  }

  private refreshSupports(): void {
    for (const piece of this.pieces) {
      if (piece.held) continue
      piece.supportId = null
    }
    const free = this.pieces.filter((p) => !p.held && p.kind !== 'litter')
    for (const piece of free) {
      let best: Piece | null = null
      let bestY = -1
      for (const other of free) {
        if (other.id === piece.id) continue
        if (other.y >= piece.y - 0.05) continue
        const top = other.y + (other.kind === 'can' ? CAN_H : TOTE_H)
        if (Math.abs(piece.y - top) > 0.28) continue
        if (Math.hypot(piece.x - other.x, piece.z - other.z) > 0.7) continue
        if (other.y > bestY) {
          best = other
          bestY = other.y
        }
      }
      if (best) piece.supportId = best.id
    }
  }

  private tryIntake(): void {
    const profile = ROBOT_BY_ID[this.robotId]
    if (this.held.some((id) => this.piece(id)?.kind === 'can')) {
      this.flash('Cap already on — deposit or litter')
      return
    }
    const toteCount = this.held.filter((id) => {
      const k = this.piece(id)?.kind
      return k === 'gray' || k === 'yellow'
    }).length
    if (toteCount >= profile.maxTotes) {
      this.flash(`Max stack ${profile.maxTotes}`)
      return
    }
    const target = this.nearestFree(['gray', 'yellow'], profile.intakeRange)
    if (!target) {
      this.flash('No tote in intake range')
      return
    }
    this.detach(target)
    target.held = true
    this.held.push(target.id)
    this.physics.setHeld(target, true)
    this.elevator = 0.5 + this.held.length * 0.15
    this.intakeAnim = 1
    this.flash(`Intake ${toteCount + 1}/${profile.maxTotes}`)
  }

  private tryCan(): void {
    const profile = ROBOT_BY_ID[this.robotId]
    const holdingCan = this.held.find((id) => this.piece(id)?.kind === 'can')
    if (holdingCan) {
      this.flash('Already holding a container')
      return
    }
    const target = this.nearestFree(['can'], profile.canRange)
    if (!target) {
      this.flash('No container in range')
      return
    }
    this.detach(target)
    target.held = true
    this.held.push(target.id)
    this.physics.setHeld(target, true)
    this.canArmAnim = 1
    this.flash(this.held.length > 1 ? 'Container capped' : 'Container grabbed')
  }

  private tryLitter(): void {
    const holdingLitter = this.held.find((id) => this.piece(id)?.kind === 'litter')
    const canId = this.held.find((id) => this.piece(id)?.kind === 'can')
    if (holdingLitter && canId) {
      this.flash('Litter in container')
      return
    }
    if (holdingLitter) {
      const litter = this.piece(holdingLitter)!
      this.held = this.held.filter((id) => id !== holdingLitter)
      litter.held = false
      if (this.robot.z > -STEP_HALF - 2.2) {
        litter.x = this.robot.x
        litter.z = Math.min(HALF_L - 2, STEP_HALF + 3.5)
        litter.y = LITTER_D / 2
        this.flash('Litter tossed to opponent side')
      } else {
        litter.x = this.robot.x + this.camForward.x * 1.6
        litter.z = this.robot.z + this.camForward.z * 1.6
        litter.y = surfaceY(litter.x, litter.z, 'red') + LITTER_D / 2
        this.flash('Litter dropped')
      }
      litter.onStep = false
      this.physics.placePiece(litter, this.camForward.x * 2, 1.2, this.camForward.z * 2)
      return
    }
    const target = this.nearestFree(['litter'], 2.4)
    if (!target) {
      this.flash('No litter in range')
      return
    }
    target.held = true
    this.held.push(target.id)
    this.physics.setHeld(target, true)
    this.flash('Litter grabbed')
  }

  private tryDeposit(): void {
    if (this.held.length === 0) {
      const nearby = this.nearestStackBase(2.2)
      if (nearby) {
        this.pickupStack(nearby)
        return
      }
      this.flash('Nothing to deposit')
      return
    }
    const onPad = this.platformUnderRobot()
    const yaw = onPad ? Math.PI / 2 : this.robot.yaw
    const fx = onPad ? (onPad.minX + onPad.maxX) / 2 : this.robot.x + Math.sin(this.robot.yaw) * 1.8
    const fz = onPad ? (onPad.minZ + onPad.maxZ) / 2 : this.robot.z + Math.cos(this.robot.yaw) * 1.8
    const baseY = onPad ? PLATFORM_H : surfaceY(fx, fz, 'red')
    let y = baseY
    let support: string | null = null
    for (const id of this.held) {
      const piece = this.piece(id)
      if (!piece) continue
      piece.held = false
      piece.x = fx
      piece.z = fz
      piece.yaw = yaw
      piece.y = y
      piece.supportId = support
      piece.onPlatform = Boolean(onPad)
      piece.onStep = Math.abs(fz) <= STEP_HALF + 0.1
      this.physics.placePiece(piece)
      y += piece.kind === 'can' ? CAN_H : piece.kind === 'litter' ? LITTER_D : TOTE_H
      support = piece.id
    }
    const count = this.held.length
    this.held = []
    this.elevator = 0.4
    if (onPad) {
      const back = this.robot.z < (onPad.minZ + onPad.maxZ) / 2 ? -1.6 : 1.6
      this.physics.teleportRobot(this.robot.x, THREE.MathUtils.clamp(this.robot.z + back, onPad.minZ - 1.8, onPad.maxZ + 1.8), this.robot.yaw)
    } else {
      this.physics.teleportRobot(this.robot.x - Math.sin(this.robot.yaw) * 1.6, this.robot.z - Math.cos(this.robot.yaw) * 1.6, this.robot.yaw)
    }
    const pose = this.physics.robotPose()
    this.robot = { ...this.robot, ...pose }
    this.flash(onPad ? `Scored stack (${count})` : 'Stack placed')
    if (ROBOT_BY_ID[this.robotId].robin) this.robinTimer = 0.2
  }

  private pickupStack(base: Piece): void {
    const profile = ROBOT_BY_ID[this.robotId]
    const column: Piece[] = [base]
    let top = base
    let next = this.pieces.find((p) => p.supportId === top.id && !p.held)
    while (next) {
      column.push(next)
      top = next
      next = this.pieces.find((p) => p.supportId === top.id && !p.held)
    }
    const totes = column.filter((p) => p.kind === 'gray' || p.kind === 'yellow').length
    if (totes > profile.maxTotes) {
      this.flash('Stack too tall for this robot')
      return
    }
    this.held = column.map((p) => {
      p.held = true
      p.supportId = null
      this.physics.setHeld(p, true)
      return p.id
    })
    this.flash('Stack picked up')
  }

  private tryBurglar(): void {
    const profile = ROBOT_BY_ID[this.robotId]
    if (!profile.burglar) {
      this.flash('This robot has no can-burglar')
      return
    }
    if (this.robot.z < -STEP_HALF - 4.5) {
      this.flash('Drive to the step to burglar a can')
      return
    }
    const cans = this.pieces.filter((p) => p.kind === 'can' && !p.held && p.onStep)
    cans.sort((a, b) => Math.hypot(a.x - this.robot.x, a.z - this.robot.z) - Math.hypot(b.x - this.robot.x, b.z - this.robot.z))
    const target = cans[0]
    if (!target) {
      this.flash('No step container left')
      return
    }
    target.z = -STEP_HALF - 1.3
    target.x = THREE.MathUtils.clamp(target.x * 0.3 + this.robot.x * 0.7, -13.2, 13.2)
    target.y = 0
    target.onStep = false
    this.physics.placePiece(target, 0, 0.4, -1.4)
    this.burglarAnim = 1
    this.flash(profile.id === '548' ? 'Burglar 180 ms' : 'Step can pulled in')
  }

  private tryHp(): void {
    if (!this.nearHp()) {
      this.flash('Drive to a human player chute')
      return
    }
    if (this.hpTotes <= 0) {
      this.flash('HP tote supply empty')
      return
    }
    const side = this.robot.x >= 0 ? 1 : -1
    const pose = hpChutePose('red', side)
    const piece: Piece = {
      id: `hp-${Date.now()}-${this.hpTotes}`,
      kind: 'gray',
      x: pose.x + pose.slideX * 1.1,
      y: 0.15,
      z: pose.z + pose.slideZ * 1.1,
      yaw: pose.yaw,
      held: false,
      supportId: null,
      onPlatform: false,
      onStep: false,
    }
    this.hpTotes -= 1
    this.pieces.push(piece)
    const mesh = buildPieceMesh(piece)
    this.scene.add(mesh)
    this.pieceMeshes.set(piece.id, mesh)
    this.physics.placePiece(piece, pose.slideX * 4.2, 0.6, pose.slideZ * 4.2)
    this.flash('HP tote fed')
  }

  private nearHp(): boolean {
    for (const side of [-1, 1] as const) {
      const pose = hpChutePose('red', side)
      if (Math.hypot(this.robot.x - pose.x, this.robot.z - pose.z) < 5.4) return true
    }
    return false
  }

  private updateRobin(dt: number): void {
    if (!ROBOT_BY_ID[this.robotId].robin) return
    if (this.held.length > 0) return
    this.robinTimer += dt
    if (this.robinStack.length === 0 && this.robinTimer > 0.4) {
      const available = this.pieces.filter((p) => p.kind === 'gray' && !p.held && p.z < -HALF_L + 0.4)
      const take = available.slice(0, 6)
      if (take.length === 6) {
        this.robinStack = take.map((p) => p.id)
        let y = 0
        let support: string | null = null
        const pose = hpChutePose('red', 1)
        for (const p of take) {
          p.x = pose.x + pose.slideX * 1.6
          p.z = pose.z + pose.slideZ * 1.6
          p.y = y
          p.supportId = support
          this.physics.placePiece(p)
          y += TOTE_H
          support = p.id
        }
        this.flash('Robin built a 6-stack')
      }
    }
  }

  private updateBlueHelper(dt: number): void {
    if (this.period !== 'teleop' && this.period !== 'practice') return
    this.blueHelperT += dt
    if (this.blueHelperT < 8) return
    const yellows = this.pieces.filter((p) => p.kind === 'yellow' && p.alliance === 'blue' && !p.held && !p.onStep)
    const target = yellows[0]
    if (!target) return
    target.x = THREE.MathUtils.clamp(target.x, -4, 4)
    target.z = STEP_HALF * 0.15
    target.y = STEP_H
    target.onStep = true
    target.supportId = null
    this.physics.placePiece(target)
    this.blueHelperT = 6.5
  }

  private updateCoop(dt: number): void {
    const touching = this.pieces.some(
      (p) => p.kind === 'yellow' && p.onStep && Math.hypot(p.x - this.robot.x, p.z - this.robot.z) < ROBOT_R + 1,
    )
    const frames = this.coopTimer
    const result = evaluateCoop(this.pieces, touching, touching ? 0 : frames)
    if (result.state === 'none') {
      this.coopTimer = 0
    } else if (result.state === 'stack') {
      this.coop = 'stack'
      this.coopTimer = result.timer
    } else {
      if (this.coop !== 'stack') this.coop = 'set'
      this.coopTimer = touching ? 0 : this.coopTimer + dt * 60
    }
  }

  private animateRobot(input: InputState, dt: number): void {
    if (!this.rig) return
    this.rig.root.position.set(this.robot.x, this.robot.y, this.robot.z)
    this.rig.root.rotation.y = this.robot.yaw
    const targetElev = 0.45 + this.held.length * 0.22
    this.elevator += (targetElev - this.elevator) * Math.min(1, ROBOT_BY_ID[this.robotId].liftSpeed * dt)
    const carriage = this.rig.elevator.getObjectByName('carriage')
    if (carriage) carriage.position.y = this.elevator
    this.intakeAnim = Math.max(0, this.intakeAnim - dt * 3)
    this.rig.intake.rotation.x = this.intakeAnim * 0.4
    this.rig.intake.position.z = input.intake ? 0.1 : 0
    const roller = this.rig.intake.getObjectByName('intake-roller')
    if (roller) roller.rotation.x += dt * (input.intake ? 14 : 2)
    this.canArmAnim = Math.max(0, this.canArmAnim - dt * 2)
    this.rig.canArm.rotation.x = -0.3 - this.canArmAnim * 0.5
    this.burglarAnim = Math.max(0, this.burglarAnim - dt * 1.6)
    this.rig.burglar.visible = ROBOT_BY_ID[this.robotId].burglar && (this.burglarAnim > 0 || this.robot.z > -STEP_HALF - 3)
    this.rig.burglar.rotation.x = -this.burglarAnim * 0.8
    if (ROBOT_BY_ID[this.robotId].canWrist) this.rig.wrist.rotation.y += dt * 1.4
    for (const w of this.rig.wheels) w.rotation.x += (this.robot.vz + this.robot.vx) * dt * 2
    for (const r of this.rig.rollers) r.rotation.y += dt * 3
    if (this.rig.robin) {
      const pose = hpChutePose('red', 1)
      this.rig.robin.position.set(pose.x - this.robot.x, -this.robot.y, pose.z - this.robot.z)
      this.rig.robin.rotation.y = -this.robot.yaw
    }
  }

  private syncHeld(): void {
    let y = this.robot.y + 0.35 + this.elevator * 0.15
    const x = this.robot.x + Math.sin(this.robot.yaw) * 0.15
    const z = this.robot.z + Math.cos(this.robot.yaw) * 0.15
    for (const id of this.held) {
      const piece = this.piece(id)
      if (!piece) continue
      piece.x = x
      piece.z = z
      piece.y = y
      piece.yaw = this.robot.yaw
      piece.held = true
      y += piece.kind === 'can' ? CAN_H : piece.kind === 'litter' ? LITTER_D + 0.4 : TOTE_H
    }
  }

  private syncMeshes(): void {
    for (const piece of this.pieces) {
      const mesh = this.pieceMeshes.get(piece.id)
      if (mesh) syncPieceMesh(mesh, piece)
    }
    if (this.rig) {
      this.rig.root.position.set(this.robot.x, this.robot.y, this.robot.z)
      this.rig.root.rotation.y = this.robot.yaw
    }
  }

  private updateCamera(dt: number): void {
    const target = new THREE.Vector3()
    const desired = new THREE.Vector3()
    if (this.screen !== 'play' || this.cameraMode === 'overhead') {
      desired.set(18, 28, -36)
      target.set(0, 0, -6)
    } else if (this.cameraMode === 'chase') {
      desired.set(
        this.robot.x - Math.sin(this.robot.yaw) * 7.5,
        this.robot.y + 8.2,
        this.robot.z - Math.cos(this.robot.yaw) * 7.5,
      )
      if (desired.z < -HALF_L + 1.4) {
        desired.z = -HALF_L + 1.4
        desired.y = Math.max(desired.y, 9.5)
      }
      target.set(this.robot.x + Math.sin(this.robot.yaw) * 2.2, this.robot.y + 1.1, this.robot.z + Math.cos(this.robot.yaw) * 2.2)
    } else {
      desired.set(0, 11.5, -HALF_L - 8.5)
      target.set(this.robot.x * 0.25, 1.4, this.robot.z)
    }
    this.camera.position.lerp(desired, 1 - Math.pow(0.001, dt))
    this.camera.lookAt(target)
    this.cameraBasis()
  }

  private rebuildRobot(): void {
    if (this.rig) this.scene.remove(this.rig.root)
    this.rig = buildRobotMesh(ROBOT_BY_ID[this.robotId])
    this.scene.add(this.rig.root)
  }

  private clearPieces(): void {
    for (const mesh of this.pieceMeshes.values()) this.scene.remove(mesh)
    this.pieceMeshes.clear()
  }

  private piece(id: string): Piece | undefined {
    return this.pieces.find((p) => p.id === id)
  }

  private detach(piece: Piece): void {
    const above = this.pieces.filter((p) => p.supportId === piece.id)
    for (const child of above) child.supportId = piece.supportId
    piece.supportId = null
  }

  private nearestFree(kinds: Piece['kind'][], range: number): Piece | null {
    const fx = this.robot.x + Math.sin(this.robot.yaw) * 1.3
    const fz = this.robot.z + Math.cos(this.robot.yaw) * 1.3
    let best: Piece | null = null
    let bestD = range
    for (const piece of this.pieces) {
      if (piece.held || !kinds.includes(piece.kind)) continue
      if (piece.z > STEP_HALF + 0.2 && piece.kind !== 'litter') continue
      const d = Math.min(Math.hypot(piece.x - this.robot.x, piece.z - this.robot.z), Math.hypot(piece.x - fx, piece.z - fz))
      if (d < bestD) {
        bestD = d
        best = piece
      }
    }
    return best
  }

  private nearestStackBase(range: number): Piece | null {
    let best: Piece | null = null
    let bestD = range
    for (const piece of this.pieces) {
      if (piece.held || piece.supportId) continue
      if (piece.kind === 'litter') continue
      const d = Math.hypot(piece.x - this.robot.x, piece.z - this.robot.z)
      if (d < bestD) {
        bestD = d
        best = piece
      }
    }
    return best
  }

  private platformUnderRobot() {
    for (const side of [-1, 1] as const) {
      const p = platformLayout('red', side)
      if (inRect(this.robot.x, this.robot.z, { minX: p.minX - 1.1, maxX: p.maxX + 1.1, minZ: p.minZ - 1.1, maxZ: p.maxZ + 1.1 })) {
        return p
      }
    }
    return null
  }

  private actionHints(): {
    hint: string
    canIntake: boolean
    canScore: boolean
    canGrabCan: boolean
    canLitter: boolean
    canBurglar: boolean
    canHp: boolean
  } {
    const profile = ROBOT_BY_ID[this.robotId]
    const canIntake = Boolean(this.nearestFree(['gray', 'yellow'], profile.intakeRange)) && !this.held.some((id) => this.piece(id)?.kind === 'can')
    const canGrabCan = Boolean(this.nearestFree(['can'], profile.canRange)) && !this.held.some((id) => this.piece(id)?.kind === 'can')
    const canLitter = Boolean(this.held.find((id) => this.piece(id)?.kind === 'litter') || this.nearestFree(['litter'], 2.4))
    const canBurglar = profile.burglar && this.robot.z > -STEP_HALF - 4.5 && this.pieces.some((p) => p.kind === 'can' && p.onStep && !p.held)
    const canHp = this.nearHp() && this.hpTotes > 0
    const canScore = this.held.length > 0
    let hint = ''
    if (canScore && this.platformUnderRobot()) hint = 'Score stack'
    else if (canScore) hint = 'Drop / stack'
    else if (canIntake) hint = 'Grab tote'
    else if (canGrabCan) hint = 'Cap can'
    else if (canBurglar) hint = 'Pull step can'
    else if (canHp) hint = 'HP feed ready'
    else if (canLitter) hint = 'Litter'
    return { hint, canIntake, canScore, canGrabCan, canLitter, canBurglar, canHp }
  }

  private flash(message: string): void {
    this.message = message
    this.messageT = 1.8
  }

  private installTestApi(): void {
    const api: TestApi = {
      ready: true,
      selectRobot: (id) => this.setRobot(id),
      startPractice: () => this.startPractice(),
      startMatch: () => this.startMatch(),
      getHud: () => this.getHud(),
      snapshot: () => ({
        robot: { ...this.robot },
        held: [...this.held],
        pieces: this.pieces.map((p) => ({ id: p.id, kind: p.kind, x: p.x, y: p.y, z: p.z, held: p.held, onPlatform: p.onPlatform })),
        score: this.currentScore('red'),
        period: this.period,
        camera: this.cameraMode,
        basis: { forward: { x: this.camForward.x, z: this.camForward.z }, right: { x: this.camRight.x, z: this.camRight.z } },
        platforms: ([-1, 1] as const).map((side) => platformLayout('red', side)),
        hp: ([-1, 1] as const).map((side) => hpChutePose('red', side)),
      }),
      drive: (x, z, turn) => {
        this.injected.driveX = x
        this.injected.driveZ = z
        this.injected.turn = turn
        this.injectedDrive = x !== 0 || z !== 0 || turn !== 0
      },
      press: (action) => {
        this.pulse(action)
      },
      teleport: (x, z, yaw = 0) => {
        this.physics.teleportRobot(x, z, yaw)
        const pose = this.physics.robotPose()
        this.robot = { ...this.robot, ...pose }
      },
      scoreCycle: () => this.runScoreCycle(),
      listRobots: () => ROBOTS.map((r) => r.id),
      setCamera: (mode) => {
        this.cameraMode = mode
      },
      errors: this.errors,
    }
    window.__rr = api
  }

  private runScoreCycle(): { ok: boolean; score: number; held: number; message: string } {
    const profile = ROBOT_BY_ID[this.robotId]
    const need = Math.min(3, profile.maxTotes)
    const grays = this.pieces.filter((p) => p.kind === 'gray' && !p.held && p.z < -STEP_HALF && p.z > -HALF_L + 1)
    if (grays.length < need) return { ok: false, score: 0, held: 0, message: 'not enough totes' }
    for (let i = 0; i < need; i++) {
      const tote = grays[i]
      this.teleportNear(tote.x, tote.z)
      this.tryIntake()
    }
    const can = this.pieces.find((p) => p.kind === 'can' && !p.held && p.z < 0)
    if (can) {
      this.teleportNear(can.x, can.z)
      this.tryCan()
    }
    const pad = platformLayout('red', 1)
    this.physics.teleportRobot((pad.minX + pad.maxX) / 2, (pad.minZ + pad.maxZ) / 2, Math.PI / 2)
    const pose = this.physics.robotPose()
    this.robot = { ...this.robot, ...pose }
    this.tryDeposit()
    const score = this.currentScore('red').total
    const ok = score > 0 && this.held.length === 0
    return { ok, score, held: this.held.length, message: ok ? 'scored' : 'score cycle failed' }
  }

  private teleportNear(x: number, z: number): void {
    this.physics.teleportRobot(x, Math.min(-STEP_HALF - ROBOT_R, z - 1.4), 0)
    const pose = this.physics.robotPose()
    this.robot = { ...this.robot, ...pose }
  }
}

declare global {
  interface Window {
    __rr?: TestApi
  }
}
