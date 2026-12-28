import * as _ from 'lodash'

class Board {
  public b: Cell[][] = []
  public canvas = <HTMLCanvasElement>document.getElementById('board')
  public context: CanvasRenderingContext2D = this.canvas.getContext('2d')
  public score: number = 0

  constructor(public columns: number, public rows: number) {
    // x = COLUMNS
    // y = ROWS

    let y: number = 0

    while (y < rows) {
      let x: number = 0
      this.b.push([])
      while(x < columns) {
        this.b[y].push(new Cell(false, this.context, x, y))
        x++
      }
      y++
    }
  }
}

  getContext() : CanvasRenderingContext2D {
    return this.context
  }

// ---------------------------------------------------------------- state

type GameState = 'running' | 'paused' | 'over'

  updateScore() {
    this.score = this.score + 10
    let scoreboard: HTMLElement = document.getElementById('metric')
    scoreboard.innerHTML = this.score.toString()
  }

const queue = new PieceQueue()
const board = new Board(10, 20)
const hold = new Hold()
const lockDelay = new LockDelay()
board.draw()

// ---------------------------------------------------------------- DOM refs

const scoreEl = document.getElementById('metric')
const levelEl = document.getElementById('level')
const highScoreEl = document.getElementById('highscore')
const finalScoreEl = document.getElementById('final-score')
const recordEl = document.getElementById('record')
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

  public rotations: Cell[][][]
  public shape: Cell[][]
  public currentRotation: Cell[][]
  public rows: number
  public columns: number
  public onColor: string
function drawPieceInto(canvas: HTMLCanvasElement, type: PieceType | null): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  if (!type) return

    let piece = _.sample(pieces)
  const shape = shapeOf(type)
  const color = PIECE_COLORS[type]
  const rows = shape.length
  const cols = shape[0].length
  const ox = Math.floor((canvas.width - cols * NEXT_CELL) / 2)
  const oy = Math.floor((canvas.height - rows * NEXT_CELL) / 2)

    let nextBase: Cell[][]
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
  activePiece.lock()
  bus.lock.emit()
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
    lockDelay.update(false, performance.now())
  }
  activePiece.draw()
  activePiece.drawGhost()
}

  collision(currentX: number, currentY: number, rotation: Cell[][]): boolean {
    for (let y: number = 0; y < this.rows; y++) {
      for (let x: number = 0; x < this.columns; x++) {
        let currentCell = rotation[x][y]
        let emptyCell: boolean = currentCell.state == false

        if (emptyCell) { continue }

        let leftOverflow: boolean = currentX + x < 0
        let bottomOverflow: boolean = currentY + y > this.board.rows - 1
        let rightOverflow: boolean = currentX + x > this.board.columns - 1

        if (rightOverflow || leftOverflow || bottomOverflow) { return true }

        let positionXOfCelInBoard: number = currentX + x
        let positionYOfCelInBoard: number = currentY + y

        if (this.board.b[positionYOfCelInBoard][positionXOfCelInBoard].state) { return true }
      }
    }
  }

  down(): boolean {
    if (this.collision(this.posX, this.posY + 1, this.currentRotation) && this.posY == 0) {
      clearInterval(Game.interval);
      if (confirm('Game over! Try again?')) {
        window.location.reload()
      }
    }

    if (!this.collision(this.posX, this.posY + 1, this.currentRotation)) {
      this.posY++
    } else {
      return true
    }
    return false
  }

  left() {
    if (!this.collision(this.posX - 1, this.posY, this.currentRotation)) {
      this.posX--
    }
  }

  right() {
    if (!this.collision(this.posX + 1, this.posY, this.currentRotation)) {
      this.posX++
    }
  }

  lock() {
    for (let y:number = 0; y < this.rows; y++) {
      for (let x: number = 0; x < this.columns; x++) {
        if (this.currentRotation[x][y].state) {
          let c: Cell = this.board.b[this.posY + y][this.posX + x]
          c.state = true
          c.onColor = this.currentRotation[x][y].onColor
        }
      }
    }
    this.board.checkLines()
    this.board.draw()
  }

  shapeGenerator(bShape: boolean[][]): Cell[][] {
    let shape: Cell[][] = []
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.columns; x++) {
        if (_.isEmpty(shape[y])) { shape[y] = [] }
        shape[y][x] = new Cell(bShape[y][x], this.board.getContext(), x, y, this.onColor)
      }
    }
    return shape
  }
}

class BlankPiece extends Piece {
  public shape: Cell[][]
  public rotations: Cell[][][]

  constructor(
    public width: number,
    public height: number
  ) {
    super(<Board> null)
    this.shape = []
    for (let i = 0; i < height; i++) {
      for (let j = 0; j < width; j++) {
        if (_.isEmpty(this.shape[i])) { this.shape[i] = [] }
        this.shape[i].push(new Cell(false, <CanvasRenderingContext2D> null, 0, 0))
      }
    }
  }
}

  public rotations: Cell[][][]
  public shape: Cell[][]
  public currentRotationIndex: number
  public currentRotation: Cell[][]
function doSoftDrop(): void {
  if (state !== 'running') return
  activePiece.undraw()
  if (!activePiece.down()) {
    // Moved down one cell: award soft-drop points. Locking when grounded is
    // handled by the tick's lock delay, not here.
    board.addPoints(dropPoints('soft', 1))
    setScore(board.score)
  }
  activePiece.draw()
  activePiece.drawGhost()
}

  public rotations: Cell[][][]
  public shape: Cell[][]
  public currentRotationIndex: number
  public currentRotation: Cell[][]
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
    lockDelay.reset()
  }
  activePiece.draw()
  activePiece.drawGhost()
  bus.move.emit()
}

  public rotations: Cell[][][]
  public shape: Cell[][]
  public currentRotationIndex: number
  public currentRotation: Cell[][]
function doHardDrop(): void {
  if (state !== 'running') return
  activePiece.undraw()
  const rows = activePiece.hardDrop()
  board.addPoints(dropPoints('hard', rows))
  setScore(board.score)
  bus.harddrop.emit()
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
  hudNext()
  renderHold()
  activePiece.draw()
  activePiece.drawGhost()
  sound.play('rotate')
}

  public rotations: Cell[][][]
  public shape: Cell[][]
  public currentRotationIndex: number
  public currentRotation: Cell[][]
const actions: GameActions = {
  moveLeft: () => doMove(-1),
  moveRight: () => doMove(1),
  rotate: doRotate,
  hardDrop: doHardDrop,
}

  public rotations: Cell[][][]
  public shape: Cell[][]
  public currentRotationIndex: number
  public currentRotation: Cell[][]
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
  const overlay = document.getElementById('gameover')
  if (overlay) overlay.hidden = false
  const restart = document.getElementById('restart-button')
  if (restart) restart.focus()
}

// ---------------------------------------------------------------- subscriptions

bus.gameover.on((payload) => handleGameOver(payload.score))
bus.lineclear.on(() => setScore(board.score))
bus.levelup.on((payload) => {
  setLevel(payload.level)
  speedMs = Math.max(80, 500 - (payload.level - 1) * 40)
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
      doRotate()
      break
    case 'ArrowDown':
      doSoftDrop()
      break
    case 'ArrowLeft':
      doMove(-1)
      break
    case 'ArrowRight':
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

startInterval()