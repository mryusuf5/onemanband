// Metronoom: een lookahead-scheduler (het gebruikelijke Web Audio-patroon),
// niet de setInterval-tick die de teller/ringen aandrijft — die mag best wat
// jitteren voor een visuele indicator, maar een hoorbare klik moet sample-
// accuraat zijn, dus plant clicks vooruit op de AudioContext-klok zelf.
const LOOKAHEAD_MS = 25
const SCHEDULE_AHEAD_S = 0.1

export class Metronome {
  constructor(audioCtx, { bpm = 90, beatsPerBar = 4 } = {}) {
    this.ctx = audioCtx
    this.bpm = bpm
    this.beatsPerBar = beatsPerBar
    this.enabled = false
    this.running = false
    this.nextBeatTime = 0
    this.beatNumber = 0
    this.timerId = null
  }

  setTempo(bpm) {
    this.bpm = bpm
  }

  setEnabled(enabled) {
    this.enabled = enabled
  }

  start() {
    if (this.running) return
    this.running = true
    this.beatNumber = 0
    this.nextBeatTime = this.ctx.currentTime + 0.05
    this.timerId = setInterval(() => this.schedule(), LOOKAHEAD_MS)
  }

  stop() {
    this.running = false
    if (this.timerId) {
      clearInterval(this.timerId)
      this.timerId = null
    }
  }

  schedule() {
    while (this.nextBeatTime < this.ctx.currentTime + SCHEDULE_AHEAD_S) {
      if (this.enabled) this.click(this.nextBeatTime, this.beatNumber % this.beatsPerBar === 0)
      this.nextBeatTime += 60 / this.bpm
      this.beatNumber += 1
    }
  }

  click(time, accent) {
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.frequency.value = accent ? 1500 : 1000
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.3, time + 0.001)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.03)
    osc.connect(gain)
    gain.connect(this.ctx.destination)
    osc.start(time)
    osc.stop(time + 0.04)
  }

  dispose() {
    this.stop()
  }
}
