// Typed pub/sub for cross-module game events.
// Producers: board (lineclear), index loop (move/rotate/lock/harddrop),
// pieces (gameover), board (levelup). Consumers: audio/fx (juice pack).

class Signal {
  private listeners = new Set<() => void>()

  on(fn: () => void): void {
    this.listeners.add(fn)
  }

  emit(): void {
    for (const fn of this.listeners) fn()
  }
}

class Channel<T> {
  private listeners = new Set<(payload: T) => void>()

  on(fn: (payload: T) => void): void {
    this.listeners.add(fn)
  }

  emit(payload: T): void {
    for (const fn of this.listeners) fn(payload)
  }
}

export const bus = {
  move: new Signal(),
  rotate: new Signal(),
  lock: new Signal(),
  harddrop: new Signal(),
  lineclear: new Channel<{ rows: number[] }>(),
  levelup: new Channel<{ level: number }>(),
  gameover: new Channel<{ score: number }>(),
}