import { Board, Cell } from './board'
import { bus } from './events'
import type { TSpinResult } from './tspin'

export type PieceType = 'I' | 'O' | 'T' | 'Z' | 'L' | 'J' | 'S'

export const SHAPES: Record<PieceType, boolean[][]> = {
  I: [
    [false, true, false, false],
    [false, true, false, false],
    [false, true, false, false],
    [false, true, false, false],
  ],
  O: [
    [true, true],
    [true, true],
  ],
  T: [
    [true, true, true],
    [false, true, false],
    [false, false, false],
  ],
  Z: [
    [true, true, false],
    [false, true, true],
    [false, false, false],
  ],
  L: [
    [false, true, false],
    [false, true, false],
    [false, true, true],
  ],
  J: [
    [true, false, false],
    [true, true, true],
    [false, false, false],
  ],
  S: [
    [false, true, true],
    [true, true, false],
    [false, false, false],
  ],
}

export const PIECE_COLORS: Record<PieceType, string> = {
  I: '#22d3ee',
  O: '#facc15',
  T: '#a855f7',
  Z: '#4ade80',
  L: '#fb923c',
  J: '#3b82f6',
  S: '#34d399',
}

export function shapeOf(type: PieceType): boolean[][] {
  return SHAPES[type]
}

export class Piece {
  public rotations!: Cell[][][]
  public shape!: Cell[][]
  public currentRotationIndex: number
  public currentRotation!: Cell[][]
  public posX: number = 3
  public posY: number = 0 // So it starts hidden and out of the board
  public rows!: number
  public columns!: number
  public onColor!: string
  public type!: PieceType
  private ghostFootprint: Array<[number, number]> = []

  constructor(public board: Board) {
    this.currentRotationIndex = 0
  }

  generateRotations(): Cell[][][] {
    let rots: Cell[][][] = []
    let nextBase: Cell[][] | undefined

    for (let rotationCounter = 0; rotationCounter < 4; rotationCounter++) {
      rots[rotationCounter] = new BlankPiece(this.rows, this.columns).shape
      let destY = this.columns - 1
      for (let i = 0; i < this.columns; i++) {
        let destX = 0

        for (let j = 0; j < this.rows; j++) {
          if (!nextBase) {
            rots[rotationCounter][destY][destX] = this.shape[j][i]
          } else {
            rots[rotationCounter][destY][destX] = nextBase[j][i]
          }
          destX++
        }
        destY--
      }
      nextBase = rots[rotationCounter]
    }
    return rots
  }

  draw() {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.columns; x++) {
        if (this.currentRotation[x][y].state) {
          let c: Cell = this.board.b[this.posY + y][this.posX + x]
          c.enable()
          c.draw(this.posX + x, this.posY + y, this.onColor)
        }
      }
    }
  }

  undraw() {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.columns; x++) {
        if (this.currentRotation[x][y].state) {
          let c: Cell = this.board.b[this.posY + y][this.posX + x]
          c.disable()
          c.draw(this.posX + x, this.posY + y)
        }
      }
    }
  }

  rotate() {
    const nextIndex: number = (this.currentRotationIndex + 1) % this.rotations.length
    const nextRotation: Cell[][] = this.rotations[nextIndex]
    // SRS-lite wall kicks: try in place first, then simple offsets.
    const kicks: [number, number][] = [
      [0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1],
    ]
    for (const [dx, dy] of kicks) {
      if (!this.collision(this.posX + dx, this.posY + dy, nextRotation)) {
        this.currentRotationIndex = nextIndex
        this.currentRotation = nextRotation
        this.posX += dx
        this.posY += dy
        return
      }
    }
  }

  collision(currentX: number, currentY: number, rotation: Cell[][]): boolean {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.columns; x++) {
        let currentCell = rotation[x][y]
        let emptyCell: boolean = currentCell.state == false

        if (emptyCell) { continue }

        let leftOverflow: boolean = currentX + x < 0
        let bottomOverflow: boolean = currentY + y > this.board.rows - 1
        let rightOverflow: boolean = currentX + x > this.board.columns - 1
        let topOverflow: boolean = currentY + y < 0

        if (rightOverflow || leftOverflow || bottomOverflow || topOverflow) { return true }

        let positionXOfCelInBoard: number = currentX + x
        let positionYOfCelInBoard: number = currentY + y

        if (this.board.b[positionYOfCelInBoard][positionXOfCelInBoard].state) { return true }
      }
    }
    return false
  }

  down(): boolean {
    if (this.collision(this.posX, this.posY + 1, this.currentRotation)) {
      if (this.posY == 0) {
        bus.gameover.emit({ score: this.board.score })
      }
      return true
    }
    this.posY++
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

  // Hard-drops the piece to its landing position and returns the number of
  // rows it fell (landingY - startY). Callers use the return value for drop
  // scoring; no scoring happens here.
  hardDrop(): number {
    const startY: number = this.posY
    while (!this.collision(this.posX, this.posY + 1, this.currentRotation)) {
      this.posY++
    }
    return this.posY - startY
  }

  // Landing preview: draws a translucent ghost at the hard-drop landing
  // position straight onto the board canvas. Board cell state is never
  // touched; the previously drawn ghost is repainted as empty first so it
  // does not linger after moves, locks, or line clears.
  drawGhost(): void {
    const ctx = this.board.context
    ctx.globalAlpha = 1
    for (const [gx, gy] of this.ghostFootprint) {
      const cell = this.board.b[gy][gx]
      if (!cell.state) {
        cell.draw(gx, gy)
      }
    }
    this.ghostFootprint = []

    // draw() leaves the piece's own cells enabled on the board, and
    // collision() would treat them as obstacles. Temporarily clear them
    // so the landing simulation sees only locked cells and the floor.
    const own: Cell[] = []
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.columns; x++) {
        if (this.currentRotation[x][y].state) {
          const c: Cell = this.board.b[this.posY + y][this.posX + x]
          if (c.state) {
            c.disable()
            own.push(c)
          }
        }
      }
    }

    let landingY: number = this.posY
    while (!this.collision(this.posX, landingY + 1, this.currentRotation)) {
      landingY++
    }

    for (const c of own) {
      c.enable()
    }

    if (landingY === this.posY) {
      return
    }

    ctx.globalAlpha = 0.25
    const bevel = 2
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.columns; x++) {
        if (!this.currentRotation[x][y].state) { continue }
        const bx: number = this.posX + x
        const by: number = landingY + y
        const px: number = bx * Cell.CELL_WIDTH
        const py: number = by * Cell.CELL_HEIGHT
        const w: number = Cell.CELL_WIDTH
        const h: number = Cell.CELL_HEIGHT
        ctx.fillStyle = this.onColor
        ctx.fillRect(px, py, w, h)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
        ctx.fillRect(px, py, w, bevel)
        ctx.fillRect(px, py, bevel, h)
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'
        ctx.fillRect(px, py + h - bevel, w, bevel)
        ctx.fillRect(px + w - bevel, py, bevel, h)
        this.ghostFootprint.push([bx, by])
      }
    }
    ctx.globalAlpha = 1
  }

  // `tspin` is the caller's detectTSpin() verdict for this lock; it is
  // passed through to Board.checkLines() for scoring and the banner.
  lock(tspin: TSpinResult = 'none') {
    for (let y: number = 0; y < this.rows; y++) {
      for (let x: number = 0; x < this.columns; x++) {
        if (this.currentRotation[x][y].state) {
          let c: Cell = this.board.b[this.posY + y][this.posX + x]
          c.state = true
          c.onColor = this.currentRotation[x][y].onColor
        }
      }
    }
    this.board.checkLines(tspin)
    this.board.draw()
  }

  shapeGenerator(bShape: boolean[][]): Cell[][] {
    let shape: Cell[][] = []
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.columns; x++) {
        if (!shape[y]) { shape[y] = [] }
        shape[y][x] = new Cell(bShape[y][x], this.board.context, x, y, this.onColor)
      }
    }
    return shape
  }
}

// Standalone empty-grid factory (not a Piece): seeds a grid of the right
// dimensions for rotation generation; every cell is overwritten afterwards.
export class BlankPiece {
  public shape: Cell[][]

  constructor(
    public width: number,
    public height: number
  ) {
    this.shape = []
    for (let i = 0; i < height; i++) {
      this.shape[i] = new Array<Cell>(width)
    }
  }
}

export class ZPiece extends Piece {
  public onColor: string = PIECE_COLORS.Z
  public type: PieceType = 'Z'

  constructor(public board: Board) {
    super(board)
    this.rows = 3
    this.columns = 3
    //  Must set shapes before handling rotations
    this.shape = this.shapeGenerator(SHAPES.Z)
    this.rotations = super.generateRotations()
    this.currentRotation = this.rotations[this.currentRotationIndex]
  }
}

export class IPiece extends Piece {
  public onColor: string = PIECE_COLORS.I
  public type: PieceType = 'I'

  constructor(public board: Board) {
    super(board)
    this.rows = 4
    this.columns = 4
    this.shape = this.shapeGenerator(SHAPES.I)
    this.rotations = super.generateRotations()
    this.currentRotation = this.rotations[this.currentRotationIndex]
  }
}

export class LPiece extends Piece {
  public onColor: string = PIECE_COLORS.L
  public type: PieceType = 'L'

  constructor(public board: Board) {
    super(board)
    this.rows = 3
    this.columns = 3
    this.shape = this.shapeGenerator(SHAPES.L)
    this.rotations = super.generateRotations()
    this.currentRotation = this.rotations[this.currentRotationIndex]
  }
}

export class OPiece extends Piece {
  public onColor: string = PIECE_COLORS.O
  public type: PieceType = 'O'

  constructor(public board: Board) {
    super(board)
    this.rows = 2
    this.columns = 2
    this.shape = this.shapeGenerator(SHAPES.O)
    this.rotations = super.generateRotations()
    this.currentRotation = this.rotations[this.currentRotationIndex]
  }
}

export class TPiece extends Piece {
  public onColor: string = PIECE_COLORS.T
  public type: PieceType = 'T'

  constructor(public board: Board) {
    super(board)
    this.rows = 3
    this.columns = 3
    this.shape = this.shapeGenerator(SHAPES.T)
    this.rotations = super.generateRotations()
    this.currentRotation = this.rotations[this.currentRotationIndex]
  }
}

export class JPiece extends Piece {
  public onColor: string = PIECE_COLORS.J
  public type: PieceType = 'J'

  constructor(public board: Board) {
    super(board)
    this.rows = 3
    this.columns = 3
    this.shape = this.shapeGenerator(SHAPES.J)
    this.rotations = super.generateRotations()
    this.currentRotation = this.rotations[this.currentRotationIndex]
  }
}

export class SPiece extends Piece {
  public onColor: string = PIECE_COLORS.S
  public type: PieceType = 'S'

  constructor(public board: Board) {
    super(board)
    this.rows = 3
    this.columns = 3
    this.shape = this.shapeGenerator(SHAPES.S)
    this.rotations = super.generateRotations()
    this.currentRotation = this.rotations[this.currentRotationIndex]
  }
}

export function createPiece(type: PieceType, board: Board): Piece {
  switch (type) {
    case 'I': return new IPiece(board)
    case 'O': return new OPiece(board)
    case 'T': return new TPiece(board)
    case 'Z': return new ZPiece(board)
    case 'L': return new LPiece(board)
    case 'J': return new JPiece(board)
    case 'S': return new SPiece(board)
  }
}