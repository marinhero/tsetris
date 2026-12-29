// Visual effects. Owned by the juice pack: lineClear flashes the cleared
// rows on the board canvas, shake jolts the board element, banner shows
// announcement text (T-spins, perfect clears, easter eggs) over the board.
// NOTE: do NOT import board.ts here — board.ts imports fx (circular).
// We reach the board canvas through the DOM instead.

// Board cell size in logical pixels (board.ts draws 20px cells; the canvas
// context is DPR-scaled by board.ts, so logical coordinates are correct).
const CELL = 20
// Full board width in logical pixels (10 columns × 20px).
const BOARD_WIDTH = 200
// Line-clear flash duration and peak opacity.
const FLASH_MS = 300
const FLASH_PEAK = 0.85

// rAF handle of the in-flight flash animation, so a new clear replaces it.
let flashHandle = 0

function getBoardCanvas(): HTMLCanvasElement | null {
  const el = document.getElementById('board')
  return el instanceof HTMLCanvasElement ? el : null
}

export const fx = {
  lineClear(rows: number[]): void {
    if (rows.length === 0) return
    const canvas = getBoardCanvas()
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Replace any in-flight flash so rectangles never stack up.
    if (flashHandle !== 0) {
      cancelAnimationFrame(flashHandle)
      flashHandle = 0
    }

    const start = performance.now()
    const tick = (now: number): void => {
      const progress = Math.min((now - start) / FLASH_MS, 1)
      const alpha = FLASH_PEAK * (1 - progress)
      for (const row of rows) {
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`
        ctx.fillRect(0, row * CELL, BOARD_WIDTH, CELL)
      }
      if (progress < 1) {
        flashHandle = requestAnimationFrame(tick)
      } else {
        flashHandle = 0
      }
    }
    flashHandle = requestAnimationFrame(tick)
  },

  shake(): void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const canvas = getBoardCanvas()
    if (!canvas) return
    canvas.classList.add('shake')
    canvas.addEventListener('animationend', () => {
      canvas.classList.remove('shake')
    }, { once: true })
  },

  banner(text: string): void {
    const el = document.getElementById('banner')
    if (!el) return
    el.textContent = text
    // Anchor the announcement over the playfield instead of a fixed viewport
    // percentage, so it never collides with the HUD or tutorial text.
    const board = getBoardCanvas()
    if (board) {
      const rect = board.getBoundingClientRect()
      el.style.top = `${rect.top + rect.height * 0.18}px`
      el.style.left = `${rect.left + rect.width / 2}px`
    }
    // Restart the pop-in animation even when banners fire back to back.
    el.classList.remove('banner-show')
    void el.offsetWidth
    el.classList.add('banner-show')
  },
}