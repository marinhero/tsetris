import { bus } from './events'
import { fx } from './fx'
import { Combo } from './combo'
import { spinLabel, spinPoints, TSpinResult } from './tspin'

// Points awarded per number of lines cleared in one checkLines call
// (index 4 = Tetris). Multiplied by the current level.
const POINTS: number[] = [0, 100, 300, 500, 800]

// Bonus for emptying the whole board with a clear (index = lines cleared),
// multiplied by the current level.
const PERFECT_CLEAR: number[] = [0, 800, 1200, 1800, 2000]

export class Board {
  public b: Cell[][] = []
  public canvas: HTMLCanvasElement
  public context: CanvasRenderingContext2D
  public score: number = 0
  public lines: number = 0
  public level: number = 1
  private combo: Combo = new Combo()

  constructor(public columns: number, public rows: number) {
    let canvas = document.getElementById('board')
    if (!canvas) {
      throw new Error('Board canvas element #board not found')
    }
    this.canvas = canvas as HTMLCanvasElement

    let context = this.canvas.getContext('2d')
    if (!context) {
      throw new Error('2D canvas context unavailable')
    }
    this.context = context

    // Render at device pixel ratio so blocks stay crisp on retina screens
    const dpr = window.devicePixelRatio || 1
    if (dpr > 1) {
      const width = this.canvas.width
      const height = this.canvas.height
      this.canvas.width = Math.round(width * dpr)
      this.canvas.height = Math.round(height * dpr)
      context.scale(dpr, dpr)
    }

    for (let y: number = 0; y < rows; y++) {
      this.b.push([])
      for (let x: number = 0; x < columns; x++) {
        this.b[y].push(new Cell(false, this.context, x, y))
      }
    }
  }

  draw() {
    let y: number = 0
    while (y < this.rows) {
      let x: number = 0
      while (x < this.columns) {
        this.b[y][x].draw(x, y)
        x++
      }
      y++
    }
  }

  addPoints(points: number) {
    this.score += points
  }

  // Longest combo streak this run (game-over stats).
  get bestCombo(): number {
    return this.combo.bestCombo
  }

  copyFrom(ref: number) {
    for (; ref >= 1; ref--) {
      for (let x: number = 0; x < this.columns; x++) {
        this.b[ref][x] = this.b[ref - 1][x]
      }
    }
    for (let x: number = 0; x < this.columns; x++) {
      this.b[0][x] = new Cell(false, this.context, x, 0)
    }
  }

  checkLines(tspin: TSpinResult = 'none') {
    const cleared: number[] = []
    for (let y = 0; y < this.rows; y++) {
      let tetris: boolean = true
      for (let x = 0; x < this.columns; x++) {
        tetris = tetris && this.b[y][x].state
      }
      if (tetris) {
        cleared.push(y)
        this.copyFrom(y)
      }
    }
    this.combo.register(cleared.length)
    const count = cleared.length

    if (count > 0) {
      const previousLevel = this.level
      const base = tspin === 'none' ? POINTS[count] : spinPoints(tspin, count)
      this.score += base * this.level + this.combo.bonus(this.level)
      this.lines += count
      this.level = Math.floor(this.lines / 10) + 1

      // Banners announce spins and perfect clears; both can land in one
      // message ("T-SPIN DOUBLE + PERFECT CLEAR!").
      const banners: string[] = []
      if (tspin !== 'none') banners.push(spinLabel(tspin, count))
      if (this.isBoardEmpty()) {
        this.score += PERFECT_CLEAR[count] * this.level
        banners.push('PERFECT CLEAR!')
      }
      if (banners.length > 0) fx.banner(banners.join(' + '))

      bus.lineclear.emit({ rows: cleared })
      fx.lineClear(cleared)
      fx.shake()

      if (this.level > previousLevel) {
        bus.levelup.emit({ level: this.level })
      }
    } else if (tspin !== 'none') {
      // A spin that cleared no line still scores and announces itself.
      this.score += spinPoints(tspin, 0) * this.level
      fx.banner(spinLabel(tspin, 0))
    }
  }

  private isBoardEmpty(): boolean {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.columns; x++) {
        if (this.b[y][x].state) return false
      }
    }
    return true
  }
}

export class Cell {
  static CELL_WIDTH: number = 20
  static CELL_HEIGHT: number = 20
  static BEVEL: number = 3
  static BACKGROUND_COLOR: string = '#0f172a'
  static GRID_COLOR: string = '#1e293b'
  static ON_COLOR: string = '#22d3ee'

  constructor(
    public state: boolean,
    public context: CanvasRenderingContext2D,
    public posX: number,
    public posY: number,
    public onColor: string = Cell.ON_COLOR) {
  }

  enable() {
    this.state = true
  }

  disable() {
    this.state = false
  }

  draw(x: number = this.posX, y: number = this.posY, color: string = this.onColor) {
    const ctx = this.context
    const px = x * Cell.CELL_WIDTH
    const py = y * Cell.CELL_HEIGHT
    const w = Cell.CELL_WIDTH
    const h = Cell.CELL_HEIGHT

    if (!this.state) {
      // Empty cell: panel fill with a faint grid line around it
      ctx.fillStyle = Cell.GRID_COLOR
      ctx.fillRect(px, py, w, h)
      ctx.fillStyle = Cell.BACKGROUND_COLOR
      ctx.fillRect(px + 0.5, py + 0.5, w - 1, h - 1)
      return
    }

    // Filled cell: flat color with a retro bevel (light top-left, dark bottom-right)
    ctx.fillStyle = color
    ctx.fillRect(px, py, w, h)

    const b = Cell.BEVEL
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
    ctx.fillRect(px, py, w, b)
    ctx.fillRect(px, py, b, h)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'
    ctx.fillRect(px, py + h - b, w, b)
    ctx.fillRect(px + w - b, py, b, h)
  }
}