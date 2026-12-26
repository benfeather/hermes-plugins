/** The pitch of each clearly voiced 50 ms window, by autocorrelation: it tells two voices apart. */
function pitches(samples: Float32Array, rate: number): number[] {
  const size = Math.round(rate / 20)
  const found: number[] = []
  for (let at = 0; at + size * 2 < samples.length; at += size * 2) {
    let energy = 0
    for (let i = 0; i < size; i++) energy += samples[at + i]! ** 2
    if (energy / size < 0.002) continue
    let best = 0
    let bestLag = 0
    for (let lag = Math.round(rate / 350); lag < rate / 70; lag++) {
      let sum = 0
      for (let i = 0; i < size; i++) sum += samples[at + i]! * samples[at + i + lag]!
      if (sum > best) [best, bestLag] = [sum, lag]
    }
    if (best > energy * 0.6) found.push(rate / bestLag)
  }
  return found
}

/** Plays s16le mono PCM as it arrives, and measures it. */
export class Player {
  readonly context = new AudioContext()
  readonly #started = performance.now()
  #at = 0
  #carry = new Uint8Array(0)
  firstAudioMs = 0
  chunks = 0
  seconds = 0
  peak = 0
  readonly #pitches: number[] = []
  /** Seconds of audio still arriving after playback began: over 0 means it played while streaming. */
  secondsAfterFirst = 0

  push(bytes: Uint8Array<ArrayBuffer>, rate: number): void {
    const joined = new Uint8Array(this.#carry.length + bytes.length)
    joined.set(this.#carry)
    joined.set(bytes, this.#carry.length)
    const count = joined.length >> 1
    this.#carry = joined.slice(count * 2)
    if (count === 0) return
    const samples = Float32Array.from(new Int16Array(joined.buffer, 0, count), (v) => v / 32768)
    for (const v of samples) this.peak = Math.max(this.peak, Math.abs(v))
    this.#pitches.push(...pitches(samples, rate))
    const buffer = this.context.createBuffer(1, count, rate)
    buffer.copyToChannel(samples, 0)
    const source = this.context.createBufferSource()
    source.buffer = buffer
    source.connect(this.context.destination)
    this.#at = Math.max(this.#at, this.context.currentTime)
    source.start(this.#at)
    this.#at += buffer.duration
    this.chunks += 1
    this.seconds += buffer.duration
    if (this.firstAudioMs === 0) this.firstAudioMs = performance.now() - this.#started
    else this.secondsAfterFirst += buffer.duration
  }

  report(): string {
    const done = Math.round(performance.now() - this.#started)
    return `first audio ${Math.round(this.firstAudioMs)} ms, all received ${done} ms, ${this.chunks} chunks, ${this.seconds.toFixed(2)} s of audio (${this.secondsAfterFirst.toFixed(2)} s arrived after playback began), peak ${this.peak.toFixed(2)}, median pitch ${this.#pitches.toSorted((a, b) => a - b)[this.#pitches.length >> 1]?.toFixed(0)} Hz, context ${this.context.state}`
  }
}
