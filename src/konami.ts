// Konami code listener (↑↑↓↓←→←→ B A). Pure matcher plus one document-level
// subscription; the caller decides what the code does. Any out-of-sequence
// key restarts the match from the beginning (or from step 1 if it was ↑).

const SEQUENCE = [
  'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown',
  'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight',
  'b', 'a',
] as const

export function attachKonami(onMatch: () => void): void {
  let step = 0
  document.addEventListener('keydown', (event) => {
    // Letters are case-insensitive; named keys are used as-is.
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
    if (key === SEQUENCE[step]) {
      step += 1
      if (step === SEQUENCE.length) {
        step = 0
        onMatch()
      }
    } else {
      step = key === SEQUENCE[0] ? 1 : 0
    }
  })
}