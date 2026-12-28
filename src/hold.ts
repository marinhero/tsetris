import type { PieceType } from './pieces'

export type HoldDecision = 'noop' | 'store' | 'swap'

/**
 * Standard Tetris HOLD mechanic. One slot; hold may be used at most once per
 * piece (re-enabled by the parent via resetUsed() on lock/spawn).
 */
export class Hold {
  private slot: PieceType | null = null
  private used = false

  isEmpty(): boolean {
    return this.slot === null
  }

  held(): PieceType | null {
    return this.slot
  }

  /** False once a hold has been used since the last piece lock/spawn. */
  canHold(): boolean {
    return !this.used
  }

  /** What the parent should do for the current piece right now. */
  decide(current: PieceType): HoldDecision {
    if (!this.canHold()) return 'noop'
    return this.slot === null ? 'store' : 'swap'
  }

  /**
   * Apply a decision. 'store': hold the current piece. 'swap': hold the
   * current piece and release the previously held one (parent spawns it).
   * 'noop': nothing changes.
   */
  apply(decision: HoldDecision, current: PieceType): void {
    switch (decision) {
      case 'store':
        this.slot = current
        this.used = true
        break
      case 'swap':
        this.slot = current
        this.used = true
        break
      case 'noop':
        break
    }
  }

  /** Call on piece lock/spawn so hold becomes available again. */
  resetUsed(): void {
    this.used = false
  }
}