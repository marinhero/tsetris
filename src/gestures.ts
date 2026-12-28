// Touch gestures for mobile. Owned by the mobile pack: swipe left/right to
// move, swipe down to hard drop, tap to rotate.
export interface GameActions {
  moveLeft(): void
  moveRight(): void
  rotate(): void
  hardDrop(): void
}

const SWIPE_STEP = 30
const DROP_THRESHOLD = 40
const TAP_MAX_MOVE = 10
const TAP_MAX_DURATION = 250

export function attachGestures(el: HTMLElement, actions: GameActions): void {
  el.style.touchAction = 'none'

  let activeId: number | null = null
  let startX = 0
  let startY = 0
  let startTime = 0
  let lastFireX = 0
  let dropped = false

  el.addEventListener('pointerdown', (e: PointerEvent) => {
    if (activeId !== null) return // multi-touch: only track the first pointer
    activeId = e.pointerId
    startX = e.clientX
    startY = e.clientY
    startTime = performance.now()
    lastFireX = startX
    dropped = false
    el.setPointerCapture(e.pointerId)
  })

  el.addEventListener(
    'pointermove',
    (e: PointerEvent) => {
      if (e.pointerId !== activeId) return
      const dx = e.clientX - startX
      const dy = e.clientY - startY

      // Downward swipe takes priority while vertically dominant; once per swipe.
      if (!dropped && dy >= DROP_THRESHOLD && Math.abs(dy) > Math.abs(dx)) {
        dropped = true
        actions.hardDrop()
        e.preventDefault()
        return
      }

      // Horizontal swipe: fire every additional SWIPE_STEP px of travel.
      if (Math.abs(dx) >= SWIPE_STEP) {
        const delta = e.clientX - lastFireX
        if (Math.abs(delta) >= SWIPE_STEP) {
          if (delta > 0) actions.moveRight()
          else actions.moveLeft()
          lastFireX = e.clientX
          e.preventDefault()
        }
      }
    },
    { passive: false }
  )

  el.addEventListener(
    'pointerup',
    (e: PointerEvent) => {
      if (e.pointerId !== activeId) return
      const dx = e.clientX - startX
      const dy = e.clientY - startY
      if (
        Math.hypot(dx, dy) < TAP_MAX_MOVE &&
        performance.now() - startTime < TAP_MAX_DURATION
      ) {
        actions.rotate()
        e.preventDefault()
      }
      activeId = null
      dropped = false
    },
    { passive: false }
  )

  el.addEventListener('pointercancel', (e: PointerEvent) => {
    if (e.pointerId !== activeId) return
    activeId = null
    dropped = false
  })
}