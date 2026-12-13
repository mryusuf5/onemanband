// Opname per laag via de microfoon: rechtstreeks ruwe samples vastleggen met
// een AudioWorklet (geen MediaRecorder/Opus) tot een AudioBuffer, zodat hij
// via Web Audio naadloos kan loopen (AudioBufferSourceNode met loop = true).
// MediaRecorder+Opus gaf hier hoorbare hapering op het lusmoment: Opus voegt
// een stukje stilte ("pre-skip") toe aan het begin van elke opname, dus klonk
// de lus bij elke herhaling alsof hij heel even stopte en opnieuw begon.
let sharedContext = null
let sharedStream = null

export async function getSharedAudioContext() {
  sharedContext = sharedContext || new (window.AudioContext || window.webkitAudioContext)()
  return sharedContext
}

/** Vraagt één keer microfoontoegang en hergebruikt daarna dezelfde stream. */
export async function requestMicStream() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Deze browser ondersteunt geen microfoonopname.')
  }
  // Standaard-constraints (echoCancellation/noiseSuppression/autoGainControl
  // aan) laten de browser andere, al spelende audio in dit tabblad flink
  // dempen zodra de mic opneemt ("ducking") — vandaar dat alleen de
  // metronoom (korte klikjes) nog goed hoorbaar bleef. Expliciet uit dus.
  sharedStream = sharedStream || await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  })
  return sharedStream
}

// Inline als Blob geladen (i.p.v. een los bestand): geen afhankelijkheid van
// hoe de bundelaar worklet-bestanden serveert. Stuurt elk render-blokje
// (~128 samples) als transferable buffer naar de hoofdthread.
const WORKLET_SOURCE = `
class RecorderProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.recording = false
    this.port.onmessage = (e) => {
      if (e.data === 'start') this.recording = true
      else if (e.data === 'stop') {
        this.recording = false
        this.port.postMessage({ type: 'stopped' })
      }
    }
  }
  process(inputs) {
    const input = inputs[0]
    if (this.recording && input && input[0] && input[0].length) {
      const channel = input[0].slice()
      this.port.postMessage({ type: 'chunk', channel }, [channel.buffer])
    }
    return true
  }
}
registerProcessor('recorder-processor', RecorderProcessor)
`

let workletReady = null
function ensureWorklet(ctx) {
  if (!workletReady) {
    const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'application/javascript' }))
    workletReady = ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
  }
  return workletReady
}

// Vloeiende overgang op het lusmoment: het laatste stukje van de opname wordt
// in het eerste stukje gemengd (equal-power), in plaats van een harde knip.
// Zonder dit hoor je een klikje/hapering bij elke herhaling, ook met perfect
// getimede samples — twee losse stukjes sluiten zelden toevallig naadloos aan.
export function applyLoopCrossfade(buffer, ctx, fadeSeconds = 0.012) {
  const fadeSamples = Math.min(Math.floor(buffer.length / 4), Math.round(buffer.sampleRate * fadeSeconds))
  if (fadeSamples < 8) return buffer
  const loopLength = buffer.length - fadeSamples
  const out = ctx.createBuffer(buffer.numberOfChannels, loopLength, buffer.sampleRate)
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const src = buffer.getChannelData(ch)
    const dst = out.getChannelData(ch)
    dst.set(src.subarray(0, loopLength))
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples
      const fadeIn = Math.sin((Math.PI / 2) * t)
      const fadeOut = Math.cos((Math.PI / 2) * t)
      dst[i] = src[i] * fadeIn + src[loopLength + i] * fadeOut
    }
  }
  return out
}

/**
 * Snijdt handmatig een stukje van het begin en/of einde van een opname —
 * voor als de automatische crossfade het lusmoment nog niet helemaal gladstrijkt
 * (bijv. een klein geluidje in de opname zelf, vlak bij de rand).
 * @param {AudioBuffer} buffer
 * @param {AudioContext} ctx
 * @param {number} trimStartMs
 * @param {number} trimEndMs
 */
export function applyTrim(buffer, ctx, trimStartMs, trimEndMs) {
  if (!trimStartMs && !trimEndMs) return buffer
  const sr = buffer.sampleRate
  const startSample = Math.min(buffer.length - 1, Math.max(0, Math.round((trimStartMs / 1000) * sr)))
  const endSample = Math.max(startSample + 1, buffer.length - Math.round((trimEndMs / 1000) * sr))
  const out = ctx.createBuffer(buffer.numberOfChannels, endSample - startSample, sr)
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    out.getChannelData(ch).set(buffer.getChannelData(ch).subarray(startSample, endSample))
  }
  return out
}

/** Neemt één laag op: `start()`, later `stop()` → een AudioBuffer. */
export class TrackRecorder {
  constructor() {
    this.ctx = null
    this.node = null
    this.source = null
    this.sink = null
    this.chunks = []
    this.samplesSoFar = 0
    this.waitingForSound = false
    this.threshold = 0.025
    this.onsetIndex = null
    // Callback: wordt één keer aangeroepen zodra het geluidsniveau de
    // drempel haalt (alleen relevant met waitForSound).
    this.onOnset = null
  }

  /** @param {{ waitForSound?: boolean, threshold?: number }} [options] */
  async start(options = {}) {
    const stream = await requestMicStream()
    const ctx = await getSharedAudioContext()
    await ensureWorklet(ctx)
    this.ctx = ctx
    this.chunks = []
    this.samplesSoFar = 0
    this.waitingForSound = !!options.waitForSound
    this.threshold = options.threshold ?? 0.025
    this.onsetIndex = this.waitingForSound ? null : 0
    this.source = ctx.createMediaStreamSource(stream)
    this.node = new AudioWorkletNode(ctx, 'recorder-processor', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: 1,
      channelCountMode: 'explicit',
    })
    // Stil doorverbinden naar de uitvoer: zonder enige outputverbinding
    // behandelen sommige browsers deze node als "niet actief" en stoppen ze
    // met process() aan te roepen.
    this.sink = ctx.createGain()
    this.sink.gain.value = 0
    this.node.connect(this.sink)
    this.sink.connect(ctx.destination)
    this.node.port.onmessage = (e) => {
      if (e.data.type === 'chunk') this.handleChunk(e.data.channel)
    }
    this.source.connect(this.node)
    this.node.port.postMessage('start')
  }

  // Elk stukje gaat altijd in de buffer; wachten we nog op geluid, dan wordt
  // het ook op niveau gecontroleerd zodat we het exacte opnamemoment weten.
  handleChunk(channel) {
    this.chunks.push(channel)
    if (this.waitingForSound) {
      let peak = 0
      for (let i = 0; i < channel.length; i++) {
        const abs = Math.abs(channel[i])
        if (abs > peak) peak = abs
      }
      if (peak >= this.threshold) {
        this.onsetIndex = this.samplesSoFar
        this.waitingForSound = false
        this.onOnset?.()
      }
    }
    this.samplesSoFar += channel.length
  }

  /** @returns {Promise<AudioBuffer>} */
  async stop() {
    const ctx = this.ctx
    return new Promise((resolve, reject) => {
      if (!this.node) {
        reject(new Error('Geen actieve opname.'))
        return
      }
      this.node.port.onmessage = (e) => {
        if (e.data.type === 'chunk') {
          this.handleChunk(e.data.channel)
        } else if (e.data.type === 'stopped') {
          this.disconnect()
          const totalLength = this.chunks.reduce((sum, c) => sum + c.length, 0)
          // Niets gehoord vóór het begin wachten is in orde (gewoon vanaf 0).
          const onset = this.onsetIndex ?? 0
          const length = Math.max(1, totalLength - onset)
          if (totalLength === 0) {
            reject(new Error('Opname is leeg.'))
            return
          }
          const raw = ctx.createBuffer(1, length, ctx.sampleRate)
          const out = raw.getChannelData(0)
          let offset = 0
          let skip = onset
          this.chunks.forEach((chunk) => {
            if (skip >= chunk.length) { skip -= chunk.length; return }
            const slice = skip > 0 ? chunk.subarray(skip) : chunk
            out.set(slice, offset)
            offset += slice.length
            skip = 0
          })
          this.chunks = []
          resolve(applyLoopCrossfade(raw, ctx))
        }
      }
      this.node.port.postMessage('stop')
    })
  }

  disconnect() {
    try { this.source?.disconnect() } catch { /* al losgekoppeld */ }
    try { this.node?.disconnect() } catch { /* al losgekoppeld */ }
    try { this.sink?.disconnect() } catch { /* al losgekoppeld */ }
    this.node = null
    this.source = null
    this.sink = null
  }

  /** Breekt een lopende opname af zonder hem te bewaren (bijv. bij verwijderen). */
  cancel() {
    this.disconnect()
    this.chunks = []
    this.waitingForSound = false
    this.onsetIndex = null
    this.onOnset = null
  }
}

/** Stopt de gedeelde microfoonstream (bijv. bij het verlaten van het scherm). */
export function releaseMicStream() {
  sharedStream?.getTracks().forEach((t) => t.stop())
  sharedStream = null
}
