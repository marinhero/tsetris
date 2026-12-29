// T-spin detection and scoring (pure logic — no DOM, no imports).
//
// Board and piece are reached through structural interfaces so this module
// never joins an import cycle; Board and Piece satisfy them as-is.
//
// Wiring: index.ts tracks whether the piece's last successful action was a
// rotation and calls detectTSpin() right before the piece locks (the piece
// must be undrawn, so only locked cells remain on the board). The result is
// handed to Board.checkLines(), which applies spinPoints() and announces via
// fx.banner().

export type TSpinResult = 'none' | 'mini' | 'full'

interface SpinCell {
  state: boolean
}

interface SpinBoard {
  b: SpinCell[][]
  columns: number
  rows: number
}

interface SpinPiece {
  type: string
  posX: number
  posY: number
  currentRotation: SpinCell[][]
}

// Classic T-spin points, indexed by lines cleared (0 = spin with no clear).
// A mini spin that somehow clears 2+ lines scores as a full spin.
const SPIN_POINTS: Record<'mini' | 'full', number[]> = {
  mini: [100, 200, 1200, 1600],
  full: [400, 800, 1200, 1600],
}

const CLEAR_NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE']

export function spinPoints(result: TSpinResult, lines: number): number {
  if (result === 'none') return 0
  const clamped = Math.min(Math.max(lines, 0), 3)
  return SPIN_POINTS[result][clamped]
}

export function spinLabel(result: TSpinResult, lines: number): string {
  if (result === 'none') return ''
  const clamped = Math.min(Math.max(lines, 0), 3)
  const suffix = clamped > 0 ? ` ${CLEAR_NAMES[clamped]}` : ''
  return result === 'mini' ? `T-SPIN MINI${suffix}` : `T-SPIN${suffix}`
}

export function detectTSpin(
  board: SpinBoard,
  piece: SpinPiece,
  lastWasRotation: boolean,
): TSpinResult {
  // The placement must have been satisfied by a rotation, and only the T
  // piece can spin.
  if (!lastWasRotation || piece.type !== 'T') return 'none'

  const { posX, posY } = piece

  // Corner test on the 3x3 bounding box: walls and floor count as occupied.
  const corner = (x: number, y: number): boolean =>
    x < 0 || x >= board.columns || y < 0 || y >= board.rows || board.b[y][x].state
  const corners = [
    corner(posX, posY),
    corner(posX + 2, posY),
    corner(posX, posY + 2),
    corner(posX + 2, posY + 2),
  ]
  // 3-point rule: fewer than 3 occupied corners is not a spin.
  if (corners.filter(Boolean).length < 3) return 'none'

  // Find the nub: the one cell whose removal leaves the other three in a
  // line. Its side relative to the bar is the T's facing.
  const cells: Array<[number, number]> = []
  for (let x = 0; x < 3; x++) {
    for (let y = 0; y < 3; y++) {
      if (piece.currentRotation[x][y].state) cells.push([x, y])
    }
  }
  let nub: [number, number] | null = null
  let bar: Array<[number, number]> = []
  for (const cell of cells) {
    const rest = cells.filter(([x, y]) => x !== cell[0] || y !== cell[1])
    const collinear =
      rest.every(([x]) => x === rest[0][0]) || rest.every(([, y]) => y === rest[0][1])
    if (collinear) {
      nub = cell
      bar = rest
      break
    }
  }
  // A real T piece always has exactly one nub; unreachable otherwise.
  if (!nub) return 'none'

  // Front corners: the two bounding-box corners on the side the nub points.
  const horizontalBar = bar.every(([, y]) => y === bar[0][1])
  const front: Array<[number, number]> = horizontalBar
    ? nub[1] > bar[0][1]
      ? [[0, 2], [2, 2]]
      : [[0, 0], [2, 0]]
    : nub[0] > bar[0][0]
      ? [[2, 0], [2, 2]]
      : [[0, 0], [0, 2]]

  // Both front corners occupied -> full T-spin; one front + two back -> mini.
  const frontFilled = front.filter(([cx, cy]) => corner(posX + cx, posY + cy)).length
  return frontFilled === 2 ? 'full' : 'mini'
}