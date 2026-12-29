// Combo scoring for consecutive line clears (no DOM, pure logic).
//
// Wiring order on EVERY piece lock:
//   1. combo.register(linesCleared)  — updates the streak for this lock
//   2. combo.bonus(level)            — points for this lock, must be called
//      AFTER register() so the streak already includes the current lock.

// Points for a single lock given the streak AFTER registering that lock.
// The first clear in a chain (streak 1) gives 0, the second gives
// 50 * level, the third 100 * level, etc.
export function comboBonus(streak: number, level: number): number {
  return 50 * Math.max(0, streak - 1) * level
}

export class Combo {
  // Number of consecutive locking pieces that cleared at least one line.
  // 0 means no active combo.
  private streakCount: number = 0

  // Longest streak reached this run (shown in the game-over stats).
  private bestStreak: number = 0

  // Call once per piece lock with the number of lines that lock cleared.
  register(linesCleared: number): void {
    this.streakCount = linesCleared >= 1 ? this.streakCount + 1 : 0
    if (this.streakCount > this.bestStreak) this.bestStreak = this.streakCount
  }

  get streak(): number {
    return this.streakCount
  }

  get bestCombo(): number {
    return this.bestStreak
  }

  // Bonus points for the CURRENT lock. Call AFTER register() for that lock:
  // a non-clearing lock resets the streak to 0 and yields 0 bonus; the first
  // clear of a new chain yields 0; each subsequent consecutive clear adds
  // 50 * level more than the previous one.
  bonus(level: number): number {
    return comboBonus(this.streakCount, level)
  }
}