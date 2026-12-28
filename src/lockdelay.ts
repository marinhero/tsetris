// Lock-delay state machine (move-reset rule).
//
// Semantics:
// - While the active piece is grounded (cannot move down), a timer runs.
//   The piece locks only after it has been grounded CONTINUOUSLY for at
//   least `delayMs`. Any successful move/rotate/spawn should call
//   `reset()`, which clears the timer and lets the piece stay alive
//   indefinitely as long as the player keeps resetting it.
// - The moment `grounded` flips false, the timer clears: the clock only
//   measures an unbroken grounded streak.
// - Pure logic: no DOM, no timers, no Date. The caller supplies `now`
//   (e.g. performance.now()) on every tick, so the same (grounded, now)
//   sequence always yields the same outputs and is deterministically
//   testable.

export class LockDelay {
  // Timestamp when the current grounded streak began; null when airborne.
  private groundedSince: number | null = null

  constructor(public delayMs: number = 500) {}

  /** True while the piece has been resting on something. */
  get grounded(): boolean {
    return this.groundedSince !== null
  }

  /**
   * Feed the current grounded state and timestamp.
   * @param grounded true if the piece cannot move down
   * @param now current timestamp (e.g. performance.now())
   * @returns true when the piece should lock (grounded continuously for >= delayMs)
   */
  update(grounded: boolean, now: number): boolean {
    if (!grounded) {
      this.groundedSince = null
      return false
    }
    if (this.groundedSince === null) {
      this.groundedSince = now
      return false
    }
    return now - this.groundedSince >= this.delayMs
  }

  /** Clear grounding state; call on spawn and on successful move/rotate. */
  reset(): void {
    this.groundedSince = null
  }
}