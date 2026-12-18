import * as CANNON from 'cannon-es'
import {
  CAN_H,
  CAN_R,
  FIELD_L,
  FIELD_W,
  HALF_L,
  HALF_W,
  HP_WALL_INSET,
  LITTER_D,
  LITTER_L,
  PLATFORM_H,
  STEP_H,
  STEP_HALF,
  TOTE_H,
  TOTE_L,
  TOTE_W,
  hpChutePose,
  platformLayout,
  type Alliance,
} from './constants'
import type { Piece } from './types'

const ROBOT_HALF = { x: 1.15, y: 0.55, z: 1.25 }

export class PhysicsSim {
  readonly world: CANNON.World
  readonly robot: CANNON.Body
  private bodies = new Map<string, CANNON.Body>()
  private groundMat: CANNON.Material
  private toteMat: CANNON.Material
  private canMat: CANNON.Material
  private litterMat: CANNON.Material
  private robotMat: CANNON.Material
  private fieldMat: CANNON.Material

  constructor() {
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -32.2, 0) })
    this.world.broadphase = new CANNON.SAPBroadphase(this.world)
    this.world.allowSleep = true
    this.world.defaultContactMaterial.friction = 0.42
    this.world.defaultContactMaterial.restitution = 0.04
    const solver = this.world.solver as CANNON.GSSolver
      solver.iterations = 10
    solver.tolerance = 0.001

    this.groundMat = new CANNON.Material('ground')
    this.toteMat = new CANNON.Material('tote')
    this.canMat = new CANNON.Material('can')
    this.litterMat = new CANNON.Material('litter')
    this.robotMat = new CANNON.Material('robot')
    this.fieldMat = new CANNON.Material('field')

    this.world.addContactMaterial(new CANNON.ContactMaterial(this.groundMat, this.toteMat, { friction: 0.55, restitution: 0.02 }))
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.fieldMat, this.toteMat, { friction: 0.72, restitution: 0.01 }))
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.fieldMat, this.canMat, { friction: 0.55, restitution: 0.02 }))
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.groundMat, this.canMat, { friction: 0.38, restitution: 0.06 }))
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.groundMat, this.litterMat, { friction: 0.28, restitution: 0.12 }))
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.toteMat, this.toteMat, { friction: 0.48, restitution: 0.03 }))
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.toteMat, this.canMat, { friction: 0.4, restitution: 0.05 }))
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.robotMat, this.toteMat, { friction: 0.35, restitution: 0.08 }))
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.robotMat, this.canMat, { friction: 0.3, restitution: 0.1 }))
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.robotMat, this.litterMat, { friction: 0.22, restitution: 0.16 }))
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.fieldMat, this.toteMat, { friction: 0.4, restitution: 0.02 }))
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.robotMat, this.fieldMat, { friction: 0.15, restitution: 0 }))

    this.buildField()
    this.robot = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: this.robotMat,
      linearDamping: 0,
      angularDamping: 0,
      fixedRotation: false,
      allowSleep: false,
    })
    this.robot.addShape(new CANNON.Box(new CANNON.Vec3(ROBOT_HALF.x, ROBOT_HALF.y, ROBOT_HALF.z)))
    this.robot.position.set(0, ROBOT_HALF.y, -25.1)
    this.world.addBody(this.robot)
  }

  resetRobot(x: number, z: number, yaw: number): void {
    this.robot.position.set(x, ROBOT_HALF.y, z)
    this.robot.velocity.set(0, 0, 0)
    this.robot.angularVelocity.set(0, 0, 0)
    this.robot.quaternion.setFromEuler(0, yaw, 0)
    this.robot.wakeUp()
  }

  syncPieces(pieces: Piece[]): void {
    const live = new Set(pieces.map((p) => p.id))
    for (const [id, body] of this.bodies) {
      if (!live.has(id)) {
        this.world.removeBody(body)
        this.bodies.delete(id)
      }
    }
    for (const piece of pieces) {
      if (piece.held || Math.abs(piece.z) > HALF_L + 0.2) {
        const existing = this.bodies.get(piece.id)
        if (existing) {
          this.world.removeBody(existing)
          this.bodies.delete(piece.id)
        }
        continue
      }
      let body = this.bodies.get(piece.id)
      if (!body) {
        body = this.makePieceBody(piece)
        this.bodies.set(piece.id, body)
        this.world.addBody(body)
      }
      if (piece.supportId && !piece.held) {
        body.type = CANNON.Body.DYNAMIC
      }
    }
  }

  pullPieces(pieces: Piece[]): void {
    for (const piece of pieces) {
      if (piece.held) continue
      const body = this.bodies.get(piece.id)
      if (!body) continue
      piece.x = body.position.x
      piece.y = Math.max(0, body.position.y - pieceHalfHeight(piece))
      piece.z = body.position.z
      const e = new CANNON.Vec3()
      body.quaternion.toEuler(e)
      piece.yaw = e.y
      piece.onStep = Math.abs(piece.z) <= STEP_HALF + 0.2 && piece.y >= STEP_H - 0.08
      piece.onPlatform = piece.y >= PLATFORM_H - 0.04 && this.onPlatform(piece.x, piece.z)
    }
  }

  setHeld(piece: Piece, held: boolean): void {
    const body = this.bodies.get(piece.id)
    if (held) {
      if (body) {
        this.world.removeBody(body)
        this.bodies.delete(piece.id)
      }
      return
    }
    if (!body) {
      const created = this.makePieceBody(piece)
      this.bodies.set(piece.id, created)
      this.world.addBody(created)
    }
  }

  placePiece(piece: Piece, vx = 0, vy = 0, vz = 0): void {
    let body = this.bodies.get(piece.id)
    if (!body) {
      body = this.makePieceBody(piece)
      this.bodies.set(piece.id, body)
      this.world.addBody(body)
    }
    body.position.set(piece.x, piece.y + pieceHalfHeight(piece), piece.z)
    body.quaternion.setFromEuler(0, piece.yaw, 0)
    body.velocity.set(vx, vy, vz)
    body.angularVelocity.set(0, 0, 0)
    body.wakeUp()
    if (piece.onPlatform) body.sleep()
  }

  driveRobot(
    wishX: number,
    wishZ: number,
    turn: number,
    dt: number,
    accel: number,
    grip: number,
    turnSpeed: number,
  ): void {
    const body = this.robot
    body.wakeUp()
    const vx = body.velocity.x
    const vz = body.velocity.z
    const blend = 1 - Math.exp(-Math.max(6, accel) * dt)
    const nextX = vx + (wishX - vx) * blend
    const nextZ = vz + (wishZ - vz) * blend
    const slip = Math.min(0.22, (1 - grip) * 0.35)
    body.velocity.x = nextX * (1 - slip) + vx * slip
    body.velocity.z = nextZ * (1 - slip) + vz * slip
    body.velocity.y = 0
    body.angularVelocity.set(0, 0, 0)
    const e = new CANNON.Vec3()
    body.quaternion.toEuler(e)
    const yaw = e.y + turn * turnSpeed * dt
    body.quaternion.setFromEuler(0, yaw, 0)
    body.position.y = ROBOT_HALF.y + this.robotSurface()
    if (body.position.z > -STEP_HALF - ROBOT_HALF.z) {
      body.position.z = -STEP_HALF - ROBOT_HALF.z
      if (body.velocity.z > 0) body.velocity.z = 0
    }
    body.position.x = clamp(body.position.x, -HALF_W + ROBOT_HALF.x, HALF_W - ROBOT_HALF.x)
    body.position.z = clamp(body.position.z, -HALF_L + ROBOT_HALF.z, -STEP_HALF - ROBOT_HALF.z)
  }

  robotPose(): { x: number; y: number; z: number; yaw: number; vx: number; vz: number } {
    const e = new CANNON.Vec3()
    this.robot.quaternion.toEuler(e)
    return {
      x: this.robot.position.x,
      y: this.robotSurface(),
      z: this.robot.position.z,
      yaw: e.y,
      vx: this.robot.velocity.x,
      vz: this.robot.velocity.z,
    }
  }

  teleportRobot(x: number, z: number, yaw: number): void {
    this.resetRobot(x, z, yaw)
    this.robot.position.y = ROBOT_HALF.y + this.robotSurface()
  }

  step(dt: number): void {
    this.world.step(1 / 60, dt, 3)
  }

  private robotSurface(): number {
    const { x, z } = this.robot.position
    if (this.onPlatform(x, z)) return PLATFORM_H
    return 0
  }

  private onPlatform(x: number, z: number): boolean {
    for (const alliance of ['red', 'blue'] as Alliance[]) {
      for (const side of [-1, 1] as const) {
        const p = platformLayout(alliance, side)
        if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) return true
      }
    }
    return false
  }

  private makePieceBody(piece: Piece): CANNON.Body {
    const body = new CANNON.Body({
      mass: piece.kind === 'can' ? 4.1 : piece.kind === 'litter' ? 0.35 : 3.5,
      material: piece.kind === 'can' ? this.canMat : piece.kind === 'litter' ? this.litterMat : this.toteMat,
      linearDamping: piece.kind === 'litter' ? 0.22 : 0.12,
      angularDamping: piece.kind === 'can' ? 0.18 : 0.28,
      allowSleep: true,
      sleepSpeedLimit: 0.18,
      sleepTimeLimit: 0.45,
    })
    if (piece.kind === 'can') {
      const cyl = new CANNON.Cylinder(CAN_R * 0.96, CAN_R, CAN_H, 10)
      const q = new CANNON.Quaternion()
      q.setFromEuler(Math.PI / 2, 0, 0)
      body.addShape(cyl, new CANNON.Vec3(), q)
    } else if (piece.kind === 'litter') {
      const cyl = new CANNON.Cylinder(LITTER_D / 2, LITTER_D / 2, LITTER_L, 8)
      const q = new CANNON.Quaternion()
      q.setFromEuler(0, 0, Math.PI / 2)
      body.addShape(cyl, new CANNON.Vec3(), q)
    } else {
      body.addShape(new CANNON.Box(new CANNON.Vec3(TOTE_L / 2, TOTE_H / 2, TOTE_W / 2)))
    }
    body.position.set(piece.x, piece.y + pieceHalfHeight(piece), piece.z)
    body.quaternion.setFromEuler(0, piece.yaw, 0)
    return body
  }

  private buildField(): void {
    const ground = new CANNON.Body({ mass: 0, material: this.groundMat })
    ground.addShape(new CANNON.Plane())
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0)
    this.world.addBody(ground)

    this.staticBox(FIELD_W, STEP_H, STEP_HALF * 2, 0, STEP_H / 2, 0)
    this.staticBox(0.18, 1.8, FIELD_L, -HALF_W - 0.1, 0.9, 0)
    this.staticBox(0.18, 1.8, FIELD_L, HALF_W + 0.1, 0.9, 0)

    for (const alliance of ['red', 'blue'] as Alliance[]) {
      const wallZ = alliance === 'red' ? -HALF_L - 0.12 : HALF_L + 0.12
      const wallSpan = FIELD_W - HP_WALL_INSET * 2
      this.staticBox(wallSpan, 6.5, 0.28, 0, 3.25, wallZ)

      for (const side of [-1, 1] as const) {
        const pose = hpChutePose(alliance, side)
        const wall = new CANNON.Body({ mass: 0, material: this.fieldMat })
        wall.addShape(new CANNON.Box(new CANNON.Vec3(HP_WALL_INSET * 0.72, 3.25, 0.12)))
        wall.position.set(pose.x, 3.25, pose.z)
        wall.quaternion.setFromEuler(0, pose.yaw, 0)
        this.world.addBody(wall)

        const p = platformLayout(alliance, side)
        const cx = (p.minX + p.maxX) / 2
        const cz = (p.minZ + p.maxZ) / 2
        this.staticBox(p.maxX - p.minX, PLATFORM_H, p.maxZ - p.minZ, cx, PLATFORM_H / 2, cz)
        this.staticBox(0.16, 6.5, BACKSTOP_SPAN(p), p.backstopX, 3.25, cz)
      }
    }
  }

  private staticBox(w: number, h: number, d: number, x: number, y: number, z: number): void {
    const body = new CANNON.Body({ mass: 0, material: this.fieldMat })
    body.addShape(new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)))
    body.position.set(x, y, z)
    this.world.addBody(body)
  }
}

function BACKSTOP_SPAN(p: { maxZ: number; minZ: number }): number {
  return Math.max(0.4, p.maxZ - p.minZ)
}

function pieceHalfHeight(piece: Piece): number {
  if (piece.kind === 'can') return CAN_H / 2
  if (piece.kind === 'litter') return LITTER_D / 2
  return TOTE_H / 2
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}
