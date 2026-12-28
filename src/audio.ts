import { bus } from './events'

// Sound engine. Owned by the juice pack: init() creates the AudioContext
// (must happen from a user gesture — autoplay policy), play() synthesizes
// chiptune effects. Mute state persists across sessions.
export type SoundName =
  | 'move'
  | 'rotate'
  | 'lock'
  | 'harddrop'
  | 'clear'
  | 'levelup'
  | 'gameover'

const MUTE_KEY = 'tsetris.muted'

class SoundEngine {
  public muted: boolean = localStorage.getItem(MUTE_KEY) === '1'

  // Single shared context, created lazily so we never stack AudioContexts.
  private ctx: AudioContext | null = null

  init(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext()
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
  }

  // One enveloped oscillator note. Frequencies glide exponentially when
  // glideTo is given; gain ramps fast up then down so nothing clicks.
  private blip(
    type: OscillatorType,
    freq: number,
    when: number,
    duration: number,
    peak: number,
    glideTo?: number,
  ): void {
    if (!this.ctx) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, when)
    if (glideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(glideTo, when + duration)
    }
    gain.gain.setValueAtTime(0.0001, when)
    gain.gain.exponentialRampToValueAtTime(peak, when + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration)
    osc.connect(gain)
    gain.connect(this.ctx.destination)
    osc.start(when)
    osc.stop(when + duration + 0.02)
  }

  play(name: SoundName): void {
    if (this.muted) return
    this.init()
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime
    switch (name) {
      case 'move':
        // Short low square blip, ~60ms
        this.blip('square', 80, t, 0.06, 0.1)
        break
      case 'rotate':
        // Higher square chirp sweeping 440→660Hz, ~70ms
        this.blip('square', 440, t, 0.07, 0.1, 660)
        break
      case 'lock':
        // Low triangle thud, ~90ms
        this.blip('triangle', 110, t, 0.09, 0.15)
        break
      case 'harddrop':
        // Descending sweep 300→80Hz, ~120ms
        this.blip('square', 300, t, 0.12, 0.12, 80)
        break
      case 'clear': {
        // Ascending arpeggio C5-E5-G5, three quick notes ~200ms total
        this.blip('square', 523.25, t, 0.06, 0.12)
        this.blip('square', 659.25, t + 0.065, 0.06, 0.12)
        this.blip('square', 783.99, t + 0.13, 0.07, 0.12)
        break
      }
      case 'levelup':
        // Two-note fanfare C5→G5, ~250ms
        this.blip('square', 523.25, t, 0.12, 0.13)
        this.blip('square', 783.99, t + 0.12, 0.13, 0.13)
        break
      case 'gameover':
        // Descending minor phrase A4-E4-A3, ~500ms
        this.blip('square', 440, t, 0.16, 0.12)
        this.blip('square', 329.63, t + 0.16, 0.16, 0.12)
        this.blip('square', 220, t + 0.32, 0.18, 0.12)
        break
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted
    localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0')
    return this.muted
  }
}

export const sound = new SoundEngine()

// Juice pack keeps these subscriptions; it only implements init/play.
bus.move.on(() => sound.play('move'))
bus.rotate.on(() => sound.play('rotate'))
bus.lock.on(() => sound.play('lock'))
bus.harddrop.on(() => sound.play('harddrop'))
bus.lineclear.on(() => sound.play('clear'))
bus.levelup.on(() => sound.play('levelup'))
bus.gameover.on(() => sound.play('gameover'))