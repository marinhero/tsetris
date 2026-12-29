import { Board } from './board'
import { Piece, PieceType, createPiece, shapeOf, PIECE_COLORS } from './pieces'
import { PieceQueue } from './queue'
import { bus } from './events'
import { sound } from './audio'
import { attachGestures, GameActions } from './gestures'
import { initPauseControls, PauseTarget } from './pause'
import { Hold } from './hold'
import { LockDelay } from './lockdelay'
import { dropPoints } from './drops'
import { fx } from './fx'
import { detectTSpin } from './tspin'
import { attachKonami } from './konami'
import { RunStats } from './stats'

declare global {
  interface Window {
    up(): void
    down(): void
    left(): void
    right(): void
    hold(): void
  }
}

// ---------------------------------------------------------------- state

type GameState = 'running' | 'paused' | 'over'

let state: GameState = 'running'
let speedMs: number = 500
let intervalId: number = 0
let activePiece: Piece
// Whether the piece's last successful action was a rotation. The T-spin
// rule requires the placement to be satisfied by a spin, so every move,
// gravity step, drop and hold clears this flag; only a successful rotate
// sets it.
let lastActionWasRotation: boolean = false

const queue = new PieceQueue()
const board = new Board(10, 20)
const hold = new Hold()
const lockDelay = new LockDelay()
const stats = new RunStats()
board.draw()

// ---------------------------------------------------------------- DOM refs

const scoreEl = document.getElementById('metric')
const levelEl = document.getElementById('level')
const highScoreEl = document.getElementById('highscore')
const finalScoreEl = document.getElementById('final-score')
const recordEl = document.getElementById('record')
const statPiecesEl = document.getElementById('stat-pieces')
const statPpmEl = document.getElementById('stat-ppm')
const statComboEl = document.getElementById('stat-combo')
const statTetrisesEl = document.getElementById('stat-tetrises')
const nextCanvases: (HTMLCanvasElement | null)[] = [
  document.querySelector<HTMLCanvasElement>('#next-0'),
  document.querySelector<HTMLCanvasElement>('#next-1'),
  document.querySelector<HTMLCanvasElement>('#next-2'),
]
const holdCanvas = document.querySelector<HTMLCanvasElement>('#hold-0')

// ---------------------------------------------------------------- HUD

const HIGH_SCORE_KEY = 'tsetris.highscore'
const NEXT_CELL = 12

function setScore(score: number): void {
  if (scoreEl) scoreEl.textContent = score.toString()
}

function setLevel(level: number): void {
  if (levelEl) levelEl.textContent = level.toString()
}

function setHighScore(high: number): void {
  if (highScoreEl) highScoreEl.textContent = high.toString()
}

function loadHighScore(): number {
  const raw = localStorage.getItem(HIGH_SCORE_KEY)
  if (raw === null) return 0
  const n = Number(raw)
  return Number.isFinite(n) ? n : 0
}

function drawPieceInto(canvas: HTMLCanvasElement, type: PieceType | null): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  if (!type) return

  const shape = shapeOf(type)
  const color = PIECE_COLORS[type]
  const rows = shape.length
  const cols = shape[0].length
  const ox = Math.floor((canvas.width - cols * NEXT_CELL) / 2)
  const oy = Math.floor((canvas.height - rows * NEXT_CELL) / 2)

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!shape[y][x]) continue
      const px = ox + x * NEXT_CELL
      const py = oy + y * NEXT_CELL
      ctx.fillStyle = color
      ctx.fillRect(px, py, NEXT_CELL, NEXT_CELL)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
      ctx.fillRect(px, py, NEXT_CELL, 2)
      ctx.fillRect(px, py, 2, NEXT_CELL)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'
      ctx.fillRect(px, py + NEXT_CELL - 2, NEXT_CELL, 2)
      ctx.fillRect(px + NEXT_CELL - 2, py, 2, NEXT_CELL)
    }
  }
}

function renderNext(types: PieceType[]): void {
  for (let i = 0; i < nextCanvases.length; i++) {
    const canvas = nextCanvases[i]
    if (canvas) drawPieceInto(canvas, types[i] ?? null)
  }
}

function renderHold(): void {
  if (!holdCanvas) return
  holdCanvas.style.opacity = hold.canHold() ? '1' : '0.45'
  drawPieceInto(holdCanvas, hold.held())
}

function hudNext(): void {
  renderNext(queue.peek(3))
}

// ---------------------------------------------------------------- loop

function lockAndSpawn(): void {
  // Both callers (tick, doHardDrop) undraw the piece before locking, so the
  // board holds only locked cells — exactly what detectTSpin() reads.
  const tspin = detectTSpin(board, activePiece, lastActionWasRotation)
  activePiece.lock(tspin)
  stats.pieces++
  bus.lock.emit()
  lastActionWasRotation = false
  activePiece = createPiece(queue.next(), board)
  hold.resetUsed()
  lockDelay.reset()
  hudNext()
  renderHold()
}

function tick(): void {
  if (state !== 'running') return
  activePiece.undraw()
  if (activePiece.down()) {
    // Grounded: lock only after the delay expires; move/rotate resets it.
    if (lockDelay.update(true, performance.now())) {
      lockAndSpawn()
    }
  } else {
    // Gravity moved the piece down: its last action is no longer a rotate.
    lastActionWasRotation = false
    lockDelay.update(false, performance.now())
  }
  activePiece.draw()
  activePiece.drawGhost()
}

function startInterval(): void {
  clearInterval(intervalId)
  intervalId = window.setInterval(tick, speedMs)
}

// ---------------------------------------------------------------- actions

function doRotate(): void {
  if (state !== 'running') return
  const before = activePiece.currentRotation
  activePiece.undraw()
  activePiece.rotate()
  if (activePiece.currentRotation !== before) {
    lockDelay.reset()
    lastActionWasRotation = true
  }
  activePiece.draw()
  activePiece.drawGhost()
  bus.rotate.emit()
}

function doSoftDrop(): void {
  if (state !== 'running') return
  activePiece.undraw()
  if (!activePiece.down()) {
    // Moved down one cell: award soft-drop points. Locking when grounded is
    // handled by the tick's lock delay, not here.
    lastActionWasRotation = false
    board.addPoints(dropPoints('soft', 1))
    setScore(board.score)
  }
  activePiece.draw()
  activePiece.drawGhost()
}

function doMove(dir: -1 | 1): void {
  if (state !== 'running') return
  // undraw() first: the piece's own cells are enabled on the board while
  // drawn, and collision() would treat them as obstacles.
  activePiece.undraw()
  const targetX = dir < 0 ? activePiece.posX - 1 : activePiece.posX + 1
  const blocked = activePiece.collision(targetX, activePiece.posY, activePiece.currentRotation)
  if (!blocked) {
    if (dir < 0) activePiece.left()
    else activePiece.right()
    lastActionWasRotation = false
    lockDelay.reset()
  }
  activePiece.draw()
  activePiece.drawGhost()
  bus.move.emit()
}

function doHardDrop(): void {
  if (state !== 'running') return
  activePiece.undraw()
  const rows = activePiece.hardDrop()
  board.addPoints(dropPoints('hard', rows))
  setScore(board.score)
  bus.harddrop.emit()
  fx.shake()
  // The drop is the piece's last action: no spin credit afterwards.
  lastActionWasRotation = false
  if (activePiece.down()) {
    lockAndSpawn()
  }
  activePiece.draw()
  activePiece.drawGhost()
}

function doHold(): void {
  if (state !== 'running') return
  const decision = hold.decide(activePiece.type)
  if (decision === 'noop') return
  const previous = hold.held()
  activePiece.undraw()
  hold.apply(decision, activePiece.type)
  if (decision === 'swap' && previous) {
    activePiece = createPiece(previous, board)
  } else {
    activePiece = createPiece(queue.next(), board)
  }
  lockDelay.reset()
  lastActionWasRotation = false
  hudNext()
  renderHold()
  activePiece.draw()
  activePiece.drawGhost()
  sound.play('rotate')
}

const actions: GameActions = {
  moveLeft: () => doMove(-1),
  moveRight: () => doMove(1),
  rotate: doRotate,
  hardDrop: doHardDrop,
}

// ---------------------------------------------------------------- pause

function showPauseOverlay(visible: boolean): void {
  const overlay = document.getElementById('pause')
  if (overlay) overlay.hidden = !visible
}

const pauseTarget: PauseTarget = {
  isPaused() {
    return state === 'paused'
  },
  pause() {
    if (state !== 'running') return
    state = 'paused'
    showPauseOverlay(true)
  },
  resume() {
    if (state !== 'paused') return
    state = 'running'
    lockDelay.reset()
    showPauseOverlay(false)
  },
  toggle() {
    if (state === 'paused') this.resume()
    else this.pause()
  },
}

// ---------------------------------------------------------------- game over

function handleGameOver(score: number): void {
  if (state === 'over') return
  state = 'over'
  clearInterval(intervalId)

  const high = loadHighScore()
  const isRecord = score > high
  if (isRecord) {
    localStorage.setItem(HIGH_SCORE_KEY, score.toString())
    setHighScore(score)
  }

  if (finalScoreEl) finalScoreEl.textContent = score.toString()
  if (recordEl) recordEl.hidden = !isRecord
  if (statPiecesEl) statPiecesEl.textContent = stats.pieces.toString()
  if (statPpmEl) statPpmEl.textContent = stats.piecesPerMinute().toFixed(1)
  if (statComboEl) statComboEl.textContent = `×${board.bestCombo}`
  if (statTetrisesEl) statTetrisesEl.textContent = stats.tetrises.toString()
  const overlay = document.getElementById('gameover')
  if (overlay) overlay.hidden = false
  const restart = document.getElementById('restart-button')
  if (restart) restart.focus()
}

// ---------------------------------------------------------------- subscriptions

bus.gameover.on((payload) => handleGameOver(payload.score))
bus.lineclear.on((payload) => {
  setScore(board.score)
  if (payload.rows.length === 4) stats.tetrises++
})
bus.levelup.on((payload) => {
  setLevel(payload.level)
  speedMs = Math.max(80, 500 - (payload.level - 1) * 40)
  // Level hue shift: page glow and board halo rotate 26° per level. The
  // registered custom property interpolates smoothly (see style.css).
  document.documentElement.style.setProperty(
    '--level-hue',
    String((220 + (payload.level - 1) * 26) % 360),
  )
  startInterval()
})

// ---------------------------------------------------------------- input

document.addEventListener('keydown', (event) => {
  if (state === 'over') {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      window.location.reload()
    }
    return
  }
  switch (event.key) {
    case 'ArrowUp':
      event.preventDefault()
      doRotate()
      break
    case 'ArrowDown':
      event.preventDefault()
      doSoftDrop()
      break
    case 'ArrowLeft':
      event.preventDefault()
      doMove(-1)
      break
    case 'ArrowRight':
      event.preventDefault()
      doMove(1)
      break
    case ' ':
      event.preventDefault()
      doHardDrop()
      break
    case 'c':
    case 'C':
    case 'Shift':
      if (!event.repeat) {
        event.preventDefault()
        doHold()
      }
      break
    default:
      return
  }
})

// Controller buttons in index.html call these globals (inline onClick)
window.up = doRotate
window.down = doSoftDrop
window.left = () => doMove(-1)
window.right = () => doMove(1)
window.hold = doHold

// ---------------------------------------------------------------- bootstrap

activePiece = createPiece(queue.next(), board)
activePiece.draw()
activePiece.drawGhost()

setScore(board.score)
setLevel(board.level)
setHighScore(loadHighScore())
hudNext()
renderHold()

const muteButton = document.getElementById('mute-button')
if (muteButton) {
  const renderMute = (): void => {
    muteButton.textContent = sound.muted ? '🔇' : '🔊'
    muteButton.setAttribute('aria-pressed', sound.muted ? 'true' : 'false')
    muteButton.setAttribute('aria-label', sound.muted ? 'Unmute sound' : 'Mute sound')
  }
  muteButton.addEventListener('click', () => {
    sound.toggleMute()
    renderMute()
  })
  renderMute()
}

const resumeButton = document.getElementById('resume-button')
if (resumeButton) {
  resumeButton.addEventListener('click', () => pauseTarget.resume())
}

if (holdCanvas) {
  holdCanvas.addEventListener('click', () => doHold())
}

// AudioContext must be created from a user gesture (autoplay policy)
const initAudioOnce = (): void => {
  sound.init()
  window.removeEventListener('keydown', initAudioOnce)
  window.removeEventListener('pointerdown', initAudioOnce)
}
window.addEventListener('keydown', initAudioOnce)
window.addEventListener('pointerdown', initAudioOnce)

attachGestures(board.canvas, actions)
initPauseControls(pauseTarget)

// Konami code (↑↑↓↓←→←→ B A): rainbow mode. The hue-spin animation and its
// reduced-motion fallback live in fx.css.
attachKonami(() => {
  const rainbowOn = document.documentElement.classList.toggle('rainbow')
  fx.banner(rainbowOn ? 'RAINBOW MODE!' : 'RAINBOW OFF')
})

startInterval()