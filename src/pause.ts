// Pause controls. Owned by the pause pack: P/Escape toggles pause, plus
// auto-pause policies (window blur, visibility change). No-op until
// implemented; the loop state machine and overlay live in index.ts.
export interface PauseTarget {
  isPaused(): boolean
  pause(): void
  resume(): void
  toggle(): void
}

const TOGGLE_KEYS: Record<string, true> = { p: true, P: true, Escape: true }

export function initPauseControls(target: PauseTarget): void {
  document.addEventListener('keydown', (event) => {
    if (TOGGLE_KEYS[event.key]) {
      event.preventDefault()
      target.toggle()
    }
  })

  window.addEventListener('blur', () => {
    if (!target.isPaused()) target.pause()
  })

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !target.isPaused()) target.pause()
  })
}