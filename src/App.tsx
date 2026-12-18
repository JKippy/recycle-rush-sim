import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { RecycleEngine } from './game/engine'
import { mountRobotPreview } from './game/preview'
import { ROBOTS } from './game/robots'
import type { CameraMode, HudState, InputState, RobotId, ScoreBreakdown } from './game/types'
import './index.css'

const emptyHud = (): HudState => ({
  screen: 'title',
  period: 'menu',
  mode: 'practice',
  robotId: '1023',
  camera: 'overhead',
  paused: false,
  countdown: 3,
  timeLeft: 0,
  redScore: 0,
  blueScore: 0,
  heldTotes: 0,
  heldCan: false,
  heldLitter: false,
  stackHeight: 0,
  maxStack: 6,
  coop: 'none',
  message: '',
  red: blankScore(),
  blue: blankScore(),
  hpTotes: 30,
  hpLitter: 10,
  nearHp: false,
  landscapeHint: false,
  cameraLabel: 'Overhead',
  hint: '',
  canIntake: false,
  canScore: false,
  canGrabCan: false,
  canLitter: false,
  canBurglar: false,
  canHp: false,
})

function blankScore(): ScoreBreakdown {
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

function formatTime(period: HudState['period'], timeLeft: number): string {
  if (period === 'practice') return 'PRACTICE'
  if (period === 'countdown') return String(Math.max(0, Math.ceil(timeLeft)))
  if (period === 'results') return 'FINAL'
  const t = Math.max(0, timeLeft)
  const m = Math.floor(t / 60)
  const s = Math.floor(t % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

function periodLabel(period: HudState['period']): string {
  if (period === 'countdown') return 'READY'
  if (period === 'auto') return 'AUTO'
  if (period === 'transition') return 'SET'
  if (period === 'teleop') return 'TELEOP'
  if (period === 'practice') return 'FREE'
  if (period === 'results') return 'END'
  return 'MENU'
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<RecycleEngine | null>(null)
  const [hud, setHud] = useState<HudState>(emptyHud)
  const [screen, setScreen] = useState<'title' | 'picker' | 'play'>('title')
  const [robotId, setRobotId] = useState<RobotId>('1023')
  const [menuOpen, setMenuOpen] = useState(false)
  const [touch, setTouch] = useState(
    () => window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900,
  )
  const [legendOpen, setLegendOpen] = useState(true)
  const [showLandHint, setShowLandHint] = useState(true)

  useEffect(() => {
    const update = () => setTouch(window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900)
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const engine = new RecycleEngine(canvas, {
      onHud: (next) => {
        setHud(next)
        setScreen(next.screen)
      },
    })
    engineRef.current = engine
    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    engineRef.current?.setRobot(robotId)
  }, [robotId])

  useEffect(() => {
    engineRef.current?.setScreen(screen)
  }, [screen])

  useEffect(() => {
    if (screen !== 'play' || !hud.landscapeHint) {
      setShowLandHint(true)
      return
    }
    setShowLandHint(true)
    const id = window.setTimeout(() => setShowLandHint(false), 4200)
    return () => window.clearTimeout(id)
  }, [screen, hud.landscapeHint])

  const start = (mode: 'match' | 'practice') => {
    setScreen('play')
    setMenuOpen(false)
    if (mode === 'match') engineRef.current?.startMatch()
    else engineRef.current?.startPractice()
  }

  return (
    <div className="app">
      <canvas ref={canvasRef} className="viewport" />
      {screen === 'title' && (
        <div className="overlay title-screen">
          <p className="eyebrow">2015 FIRST Robotics Competition</p>
          <h1>RECYCLE RUSH</h1>
          <p className="lede">Stack totes, cap recycling containers, and score the step. Play on desktop or phone.</p>
          <div className="title-actions">
            <button className="primary" onClick={() => setScreen('picker')}>
              Choose robot
            </button>
          </div>
        </div>
      )}
      {screen === 'picker' && (
        <RobotPicker
          robotId={robotId}
          onSelect={setRobotId}
          onBack={() => setScreen('title')}
          onMatch={() => start('match')}
          onPractice={() => start('practice')}
        />
      )}
      {screen === 'play' && (
        <>
          <Hud
            hud={hud}
            onMenu={() => setMenuOpen(true)}
            showReset={touch && hud.mode === 'practice'}
            onReset={() => engineRef.current?.startPractice()}
          />
          {hud.period === 'countdown' && <div className="countdown">{hud.countdown || 'GO'}</div>}
          {hud.message && <div className="toast">{hud.message}</div>}
          {hud.hint && !hud.message && <div className="prompt">{hud.hint}</div>}
          <div className="cam-label">{hud.cameraLabel} cam</div>
          {hud.landscapeHint && showLandHint && !hud.message && (
            <div className="land-hint">Landscape gives more field view — portrait still plays.</div>
          )}
          {touch && hud.period !== 'results' && <TouchControls engine={engineRef} hud={hud} />}
          {!touch && (
            <div className={`legend ${legendOpen ? '' : 'collapsed'}`}>
              <button className="legend-toggle" onClick={() => setLegendOpen((v) => !v)}>
                {legendOpen ? 'Hide controls' : 'Controls'}
              </button>
              {legendOpen && (
                <span>WASD drive · Q/E turn · Space intake · F score/drop · C can · L litter · B burglar · H HP · V cam · R reset</span>
              )}
            </div>
          )}
          {(menuOpen || hud.paused) && hud.period !== 'results' && (
            <PauseMenu
              robotId={robotId}
              onResume={() => {
                setMenuOpen(false)
                if (hud.paused) engineRef.current?.pulse('pause')
              }}
              onRobot={(id) => {
                setRobotId(id)
                engineRef.current?.setRobot(id)
              }}
              onCamera={(mode) => engineRef.current?.setCamera(mode)}
              onReset={() => {
                engineRef.current?.startPractice()
                setMenuOpen(false)
              }}
              onPicker={() => {
                setMenuOpen(false)
                setScreen('picker')
              }}
            />
          )}
          {hud.period === 'results' && (
            <Results
              hud={hud}
              onAgain={() => start('match')}
              onPractice={() => start('practice')}
              onPicker={() => setScreen('picker')}
            />
          )}
        </>
      )}
    </div>
  )
}

function RobotPicker({
  robotId,
  onSelect,
  onBack,
  onMatch,
  onPractice,
}: {
  robotId: RobotId
  onSelect: (id: RobotId) => void
  onBack: () => void
  onMatch: () => void
  onPractice: () => void
}) {
  const selected = ROBOTS.find((r) => r.id === robotId) ?? ROBOTS[1]
  return (
    <div className="overlay picker">
      <div className="picker-head">
        <button className="ghost" onClick={onBack}>
          Back
        </button>
        <h2>Select a 2015 robot</h2>
      </div>
      <div className="robot-grid">
        {ROBOTS.map((robot) => (
          <button
            key={robot.id}
            className={`robot-card ${robot.id === robotId ? 'selected' : ''}`}
            onClick={() => onSelect(robot.id)}
          >
            <div
              className="card-swatch"
              style={{
                background: `#${robot.colors.chassis.toString(16).padStart(6, '0')}`,
                color: robot.colors.chassis < 0x888888 ? '#f4f6fb' : '#111318',
              }}
            >
              {robot.team}
            </div>
            <strong>
              {robot.team} {robot.shortName}
            </strong>
            <span>{robot.name}</span>
          </button>
        ))}
      </div>
      <div className="robot-detail">
        <Preview robotId={robotId} />
        <div className="robot-detail-copy">
          <h3>
            {selected.team} {selected.name}
          </h3>
          <p className="bio">{selected.bio}</p>
          <p className="special">{selected.specialLabel}</p>
          <Stat label="Speed" value={selected.stats.speed} />
          <Stat label="Agility" value={selected.stats.agility} />
          <Stat label="Lift" value={selected.stats.lift} />
          <Stat label="Stack" value={selected.stats.stack} />
          <Stat label="Special" value={selected.stats.special} />
          <div className="title-actions">
            <button className="primary" onClick={onMatch}>
              Full match
            </button>
            <button className="secondary" onClick={onPractice}>
              Free practice
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Preview({ robotId }: { robotId: RobotId }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    return mountRobotPreview(canvas, robotId)
  }, [robotId])
  return <canvas ref={ref} className="preview" />
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <div className="bar">
        <i style={{ width: `${value}%` }} />
      </div>
      <b>{value}</b>
    </div>
  )
}

function Hud({
  hud,
  onMenu,
  onReset,
  showReset,
}: {
  hud: HudState
  onMenu: () => void
  onReset: () => void
  showReset: boolean
}) {
  return (
    <div className="hud">
      <div className="scorebar">
        <div className="score red">
          <small>RED</small>
          <b>{hud.redScore}</b>
        </div>
        <div className="clock">
          <small>{periodLabel(hud.period)}</small>
          <b>{formatTime(hud.period, hud.timeLeft)}</b>
        </div>
        <div className="score blue">
          <small>BLUE</small>
          <b>{hud.blueScore}</b>
        </div>
      </div>
      <div className="stack-chip">
        Stack {hud.stackHeight}/{hud.maxStack}
        {hud.heldCan ? ' · Can' : ''}
        {hud.heldLitter ? ' · Litter' : ''}
        {hud.coop !== 'none' ? ` · Coop ${hud.coop}` : ''}
      </div>
      <div className="hud-actions">
        {showReset && (
          <button className="reset-btn" onClick={onReset}>
            Reset
          </button>
        )}
        <button className="pause-btn" onClick={onMenu}>
          Menu
        </button>
      </div>
    </div>
  )
}

function PauseMenu({
  robotId,
  onResume,
  onRobot,
  onCamera,
  onReset,
  onPicker,
}: {
  robotId: RobotId
  onResume: () => void
  onRobot: (id: RobotId) => void
  onCamera: (mode: CameraMode) => void
  onReset: () => void
  onPicker: () => void
}) {
  return (
    <div className="overlay pause">
      <h2>Paused</h2>
      <div className="pause-robots">
        {ROBOTS.map((r) => (
          <button key={r.id} className={r.id === robotId ? 'selected' : ''} onClick={() => onRobot(r.id)}>
            {r.team}
          </button>
        ))}
      </div>
      <div className="title-actions">
        <button className="primary" onClick={onResume}>
          Resume
        </button>
        <button className="secondary" onClick={() => onCamera('overhead')}>
          Overhead
        </button>
        <button className="secondary" onClick={() => onCamera('chase')}>
          Chase
        </button>
        <button className="secondary" onClick={() => onCamera('station')}>
          Station
        </button>
        <button className="secondary" onClick={onReset}>
          Reset practice
        </button>
        <button className="ghost" onClick={onPicker}>
          Robot picker
        </button>
      </div>
    </div>
  )
}

function Results({
  hud,
  onAgain,
  onPractice,
  onPicker,
}: {
  hud: HudState
  onAgain: () => void
  onPractice: () => void
  onPicker: () => void
}) {
  const rows = useMemo(
    () => [
      ['Robot Set', hud.red.robotSet],
      ['Tote Set', hud.red.toteSet],
      ['Container Set', hud.red.containerSet],
      ['Stacked Tote Set', hud.red.stackedToteSet],
      [`Gray totes (${hud.red.grayToteCount})`, hud.red.grayTotes],
      ['Containers', hud.red.containers],
      [`Litter in cans (${hud.red.litterInCanCount})`, hud.red.litterInCan],
      [`Landfill litter (${hud.red.litterLandfillCount})`, hud.red.litterLandfill],
      [`Unprocessed litter (${hud.red.unprocessedCount})`, hud.red.unprocessed],
      ['Coopertition Set', hud.red.coopSet],
      ['Coopertition Stack', hud.red.coopStack],
    ],
    [hud.red],
  )
  const winner = hud.redScore === hud.blueScore ? 'TIE' : hud.redScore > hud.blueScore ? 'RED WINS' : 'BLUE WINS'
  return (
    <div className="overlay results">
      <p className="eyebrow">Match complete</p>
      <h2>{winner}</h2>
      <div className="result-scores">
        <div className="score red">
          <small>RED</small>
          <b>{hud.redScore}</b>
        </div>
        <div className="score blue">
          <small>BLUE</small>
          <b>{hud.blueScore}</b>
        </div>
      </div>
      <table>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={String(label)}>
              <td>{label}</td>
              <td>{value}</td>
            </tr>
          ))}
          <tr className="total">
            <td>Total</td>
            <td>{hud.red.total}</td>
          </tr>
        </tbody>
      </table>
      <div className="title-actions">
        <button className="primary" onClick={onAgain}>
          Play again
        </button>
        <button className="secondary" onClick={onPractice}>
          Practice
        </button>
        <button className="ghost" onClick={onPicker}>
          Change robot
        </button>
      </div>
    </div>
  )
}

function TouchControls({ engine, hud }: { engine: MutableRefObject<RecycleEngine | null>; hud: HudState }) {
  const set = (partial: Partial<InputState>) => engine.current?.setTouch(partial)
  return (
    <div className="touch">
      <Joystick
        className="stick left"
        onChange={(x, y) => set({ driveX: x, driveZ: -y })}
        onEnd={() => set({ driveX: 0, driveZ: 0 })}
      />
      <Joystick
        className="stick right"
        onChange={(x) => set({ turn: x })}
        onEnd={() => set({ turn: 0 })}
      />
      <button className="cam-btn" onPointerDown={(e) => { e.preventDefault(); set({ camera: true }) }} onPointerUp={() => set({ camera: false })}>
        Cam
      </button>
      <div className="actions">
        <HoldButton icon="▣" label={hud.canIntake ? 'Grab Tote' : 'Intake'} ready={hud.canIntake} dim={!hud.canIntake && hud.heldTotes >= hud.maxStack} primary onHold={(v) => set({ intake: v })} />
        <HoldButton icon="▼" label={hud.heldTotes || hud.heldCan ? (hud.canScore && hud.hint === 'Score stack' ? 'Score Stack' : 'Drop') : 'Pick Stack'} ready={hud.canScore || hud.hint === 'Drop / stack'} primary onHold={(v) => set({ stack: v })} />
        <HoldButton icon="◉" label={hud.canGrabCan ? 'Cap Can' : 'Can'} ready={hud.canGrabCan} dim={!hud.canGrabCan && !hud.heldCan} onHold={(v) => set({ can: v })} />
        <HoldButton icon="━" label="Litter" ready={hud.canLitter} dim={!hud.canLitter} onHold={(v) => set({ litter: v })} />
        <HoldButton icon="⤴" label={hud.canBurglar ? 'Pull Step Can' : 'Burglar'} ready={hud.canBurglar} dim={!hud.canBurglar} onHold={(v) => set({ burglar: v })} />
        <HoldButton icon="⇩" label="HP Feed" ready={hud.canHp} dim={!hud.canHp} onHold={(v) => set({ hp: v })} />
      </div>
    </div>
  )
}

function HoldButton({
  icon,
  label,
  onHold,
  ready,
  dim,
  primary,
}: {
  icon: string
  label: string
  onHold: (v: boolean) => void
  ready?: boolean
  dim?: boolean
  primary?: boolean
}) {
  return (
    <button
      className={`action ${primary ? 'primary-action' : ''} ${ready ? 'ready' : ''} ${dim ? 'dim' : ''}`}
      onPointerDown={(e) => {
        e.preventDefault()
        onHold(true)
      }}
      onPointerUp={() => onHold(false)}
      onPointerCancel={() => onHold(false)}
      onPointerLeave={() => onHold(false)}
    >
      <b>{icon}</b>
      <span>{label}</span>
    </button>
  )
}

function Joystick({
  className,
  onChange,
  onEnd,
}: {
  className: string
  onChange: (x: number, y: number) => void
  onEnd: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const active = useRef<number | null>(null)

  const move = (clientX: number, clientY: number) => {
    const el = ref.current
    const k = knob.current
    if (!el || !k) return
    const rect = el.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    let dx = (clientX - cx) / (rect.width / 2)
    let dy = (clientY - cy) / (rect.height / 2)
    const mag = Math.hypot(dx, dy)
    if (mag > 1) {
      dx /= mag
      dy /= mag
    }
    k.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`
    onChange(dx, dy)
  }

  return (
    <div
      ref={ref}
      className={className}
      onPointerDown={(e) => {
        e.preventDefault()
        active.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e.clientX, e.clientY)
      }}
      onPointerMove={(e) => {
        if (active.current !== e.pointerId) return
        move(e.clientX, e.clientY)
      }}
      onPointerUp={() => {
        active.current = null
        if (knob.current) knob.current.style.transform = 'translate(0,0)'
        onEnd()
      }}
      onPointerCancel={() => {
        active.current = null
        if (knob.current) knob.current.style.transform = 'translate(0,0)'
        onEnd()
      }}
    >
      <div ref={knob} className="knob" />
    </div>
  )
}
