import { PieceType } from './pieces'

const AVAILABLE: PieceType[] = ['I', 'O', 'T', 'Z', 'L', 'J', 'S']

// 7-bag randomizer: every type appears once per bag, bags shuffled.
export class PieceQueue {
  private upcoming: PieceType[] = []

  private refill(): void {
    const bag = [...AVAILABLE]
    for (let i = bag.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0
      const tmp = bag[i]
      bag[i] = bag[j]
      bag[j] = tmp
    }
    this.upcoming.push(...bag)
  }

  next(): PieceType {
    while (this.upcoming.length < 7) this.refill()
    return this.upcoming.shift()!
  }

  peek(count: number): PieceType[] {
    while (this.upcoming.length < count) this.refill()
    return this.upcoming.slice(0, count)
  }
}