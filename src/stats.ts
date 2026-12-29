// Run statistics for the game-over panel (pure logic, no DOM).
// Best combo lives on Board/Combo; pieces and tetrises are counted here.

export class RunStats {
  public pieces: number = 0
  public tetrises: number = 0

  // The run starts with the page load (restart = reload).
  private startedAt: number = performance.now()

  // Pieces per minute since the run started; 0 before the first minute.
  piecesPerMinute(now: number = performance.now()): number {
    const minutes = (now - this.startedAt) / 60000
    return minutes > 0 ? this.pieces / minutes : 0
  }
}