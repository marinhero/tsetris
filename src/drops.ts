// Drop scoring helpers. Pure logic only: no DOM, no game state.

// Points awarded per cell dropped.
export const SOFT_DROP_POINT = 1
export const HARD_DROP_POINT = 2

// Points for a drop of `cells` rows of the given kind.
export function dropPoints(kind: 'soft' | 'hard', cells: number): number {
  return cells * (kind === 'soft' ? SOFT_DROP_POINT : HARD_DROP_POINT)
}