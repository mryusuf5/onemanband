<script setup>
import {
  computed, onMounted, onUnmounted, reactive, ref, watch,
} from 'vue'
import {
  BeatCounter, Button, IconButton, LoopPad, SegmentedControl, Switch, TempoField, TrackLane, TransportButton,
} from '../components'
import BeatGeneratorPanel from '../components/BeatGeneratorPanel.vue'
import {
  TrackRecorder, getSharedAudioContext, releaseMicStream, applyLoopCrossfade, applyTrim,
} from '../audio/MicRecorder'
import { Metronome } from '../audio/Metronome'
import { stemUrl } from '../api/beatApi'
import { instrumentLabel } from '../api/beatLabels'

// ---- Beat-generator: achter een knopje, dicht bij het laden van het scherm. ----
const showBeatGenerator = ref(false)

// ---- Shared tempo clock: drives the beat counter, the loop pads' progress
// rings and the active song part's progress line. ----
const tempo = ref(90)
const running = ref(false)
const tick = ref(0)
let timer = null
function restartClock() {
  if (timer) clearInterval(timer)
  timer = setInterval(() => { if (running.value) tick.value++ }, (60000 / tempo.value) / 4)
}
onMounted(restartClock)
onUnmounted(() => clearInterval(timer))
watch(tempo, restartClock)

// Tap-tempo: gemiddelde van de laatste tikken (reset na 2s stilte).
let tapTimes = []
function onTapTempo() {
  const now = performance.now()
  tapTimes = tapTimes.filter((t) => now - t < 2000)
  tapTimes.push(now)
  if (tapTimes.length < 2) return
  const intervals = tapTimes.slice(1).map((t, i) => t - tapTimes[i])
  const avgMs = intervals.reduce((a, b) => a + b, 0) / intervals.length
  tempo.value = Math.min(240, Math.max(40, Math.round(60000 / avgMs)))
}

const sixteenth = computed(() => (tick.value % 4) + 1)
const beat = computed(() => Math.floor(tick.value / 4) % 4 + 1)
const bar = computed(() => Math.floor(tick.value / 16) % 99 + 1)

// Maten per loop-cyclus: bepaalt hoe de songdeel-balk en de vakjes-ring in
// stukken worden verdeeld (kerfjes), voor visueel inzicht in waar je zit.
const loopBars = ref(4)
const loopBarOptions = [1, 2, 4, 8].map((n) => ({ value: n, label: String(n) }))
const loopTicks = computed(() => loopBars.value * 16)
const loopProgress = computed(() => (tick.value % loopTicks.value) / loopTicks.value)

// ---- Metronoom: een eigen audio-geplande klik (zie audio/Metronome.js),
// gekoppeld aan dezelfde transport (start/stop met running). ----
const metronomeOn = ref(false)
let metronome = null
function ensureMetronome() {
  if (!metronome && audioCtx) {
    metronome = new Metronome(audioCtx, { bpm: tempo.value })
    metronome.setEnabled(metronomeOn.value)
  }
  return metronome
}
watch(tempo, (bpm) => metronome?.setTempo(bpm))
watch(metronomeOn, (on) => ensureMetronome()?.setEnabled(on))

// ---- Song parts: de tijdlijn-balk, als blokken achter elkaar (Schetsen en
// concepten, "Uit B"). Begint met één songdeel; + voegt er een toe. ----
const songParts = reactive([{ id: 1, name: 'Deel 1', repeat: 1 }])
const activePartId = ref(1)
let nextPartId = 2
function addPart() {
  songParts.push({ id: nextPartId, name: 'Deel ' + nextPartId, repeat: 1 })
  activePartId.value = nextPartId
  nextPartId++
}

// ---- Loops: één vakje per laag, begint met één lege. "+" voegt er een toe
// (tot 6, zodat toets 1-6 en de track-kleuren blijven kloppen). State is de
// ene bron van waarheid voor zowel de vakjes- als de lagen-weergave: een
// naam of toestand die je in de ene weergave zet, zie je in de andere. ----
function createTrack(num) {
  return {
    track: num, name: '', state: 'empty', bars: undefined, soloed: false, volume: 1, trimStartMs: 0, trimEndMs: 0,
  }
}
const tracks = reactive([createTrack(1)])
function addTrack() {
  if (tracks.length >= 6) return
  tracks.push(createTrack(tracks.length + 1))
}

// Voor het importeren van een gegenereerde beat: hergebruik een leeg vakje
// als dat er is, anders (tot 6) een nieuwe. Zo blijft er geen rondslingerend
// leeg vakje naast de net aangemaakte lagen staan.
function claimTrackSlot() {
  const empty = tracks.find((t) => t.state === 'empty' && countingTrack.value !== t)
  if (empty) return empty
  if (tracks.length >= 6) return null
  const t = createTrack(tracks.length + 1)
  tracks.push(t)
  return t
}

const recordingTrack = computed(() => tracks.find((t) => t.state === 'recording'))
const overdubTrack = computed(() => tracks.find((t) => t.state === 'overdub'))
const armedTrack = computed(() => tracks.find((t) => t.state === 'armed'))
const isRecording = computed(() => !!recordingTrack.value)
const isOverdubbing = computed(() => !!overdubTrack.value)
const isArmed = computed(() => !!armedTrack.value)

// ---- Opnemen via de microfoon ----
// Design jam, opnemen-knop: "Aftellen, uit 26: het getal telt af in de knop.
// Met Esc kun je annuleren." Pas na het aftellen start de echte opname; de
// opgenomen buffer loopt daarna naadloos (AudioBufferSourceNode, loop=true).
const micError = ref('')
const countingTrack = ref(null)
const countdownValue = ref(0)
let countdownTimer = null
let recordingTimerId = null
const recorder = new TrackRecorder()
const trackBuffers = new Map() // track-nummer -> AudioBuffer (geen Vue-state: binaire data)
const trackVoices = new Map() // track-nummer -> { source, gain, analyser, data }
const trackLevels = reactive({}) // track-nummer -> echte piekwaarde (AnalyserNode), voor LevelMeter
const trackProgress = reactive({}) // track-nummer -> echte afspeelpositie (0-1) in de eigen golfvorm
let audioCtx = null

// Metronoom hoorbaar tijdens aftellen én opnemen, niet alleen tijdens
// afspelen. Tijdens wachten-op-geluid (isArmed) juist níet: dan blijft alles
// stil tot je zelf geluid maakt.
const transportActive = computed(() => running.value || isRecording.value || !!countingTrack.value)

// In plaats van een vast afgeteld moment: het vakje "wapent" zich en wacht
// gewoon tot je zelf begint te spelen/zingen, dus je hoeft niet precies op het
// juiste moment op de knop te drukken — de opname begint vanaf dat moment.
const autoStartOnSound = ref(false)
const SOUND_THRESHOLD = 0.025
watch(transportActive, (active) => {
  const m = ensureMetronome()
  if (!m) return
  if (active) m.start()
  else m.stop()
})

// Echte golfvorm uit de opname zelf (geen verzonnen patroon): per emmertje
// de hoogste uitwijking, genormaliseerd op de luidste piek in de opname.
function computePeaks(buffer, bucketCount = 80) {
  const length = buffer.length
  const samplesPerBucket = Math.max(1, Math.floor(length / bucketCount))
  const peaks = []
  for (let i = 0; i < bucketCount; i++) {
    const start = i * samplesPerBucket
    const end = i === bucketCount - 1 ? length : start + samplesPerBucket
    let peak = 0
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch)
      for (let j = start; j < end; j++) {
        const abs = Math.abs(data[j])
        if (abs > peak) peak = abs
      }
    }
    peaks.push(peak)
  }
  const max = Math.max(...peaks, 0.0001)
  return peaks.map((p) => p / max)
}

// Eén gedeelde rAF-lus leest de AnalyserNode van elke spelende laag uit (voor
// het level-meter-balkje) en berekent de echte afspeelpositie binnen de eigen
// golfvorm, op basis van de AudioContext-klok die de bron zelf aandrijft —
// dus geen vaste tempo-tick, en hij bevriest vanzelf mee met audioCtx.suspend().
let levelsRafId = null
function updateLevels() {
  trackVoices.forEach((voice, trackNum) => {
    voice.analyser.getByteTimeDomainData(voice.data)
    let sumSquares = 0
    for (let i = 0; i < voice.data.length; i++) {
      const v = (voice.data[i] - 128) / 128
      sumSquares += v * v
    }
    trackLevels[trackNum] = Math.min(1, Math.sqrt(sumSquares / voice.data.length) * 4)
    trackProgress[trackNum] = ((audioCtx.currentTime - voice.startedAt) % voice.duration) / voice.duration
  })
  // Tijdens opnemen: hoeveel van de maten die automatisch stoppen is al om.
  tracks.forEach((t) => {
    if (t.state === 'recording' && audioCtx && t.recordingStartedAt != null) {
      trackProgress[t.track] = Math.min(1, (audioCtx.currentTime - t.recordingStartedAt) / t.targetSeconds)
    }
  })
  levelsRafId = requestAnimationFrame(updateLevels)
}
onMounted(() => { levelsRafId = requestAnimationFrame(updateLevels) })
onUnmounted(() => { if (levelsRafId) cancelAnimationFrame(levelsRafId) })

let autoBeginTimerId = null
function cancelCountIn() {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
  if (autoBeginTimerId) {
    clearTimeout(autoBeginTimerId)
    autoBeginTimerId = null
  }
  countingTrack.value = null
}

// Hoelang nog aftellen vóór de opname écht begint: niet een vaste 3 seconden
// (die een willekeurig punt in de maat raakt, dus niet synchroon is), maar
// precies tot de eerstvolgende keer dat een al spelende laag zijn loop
// herhaalt. Is dat te kort om nog goed voor te bereiden, dan nog één hele
// maat extra. Speelt er nog niets (eerste opname ooit), dan gewoon één maat
// aftellen op het huidige tempo — die opname wordt dan zelf de maatgever.
function nextSyncDelaySeconds() {
  const oneBarSeconds = (4 * 60) / tempo.value
  if (!audioCtx) return oneBarSeconds
  const voice = trackVoices.values().next().value
  if (!voice) return oneBarSeconds
  const elapsed = (audioCtx.currentTime - voice.startedAt) % voice.duration
  let delay = voice.duration - elapsed
  if (delay < oneBarSeconds * 0.5) delay += voice.duration
  return delay
}

// Opnamelengte: het aantal maten dat je in totaal speelt (loopBars), in 4/4,
// bij het huidige tempo. Opnemen stopt hier automatisch na, net als tikken.
const targetRecordingSeconds = computed(() => (loopBars.value * 4 * 60) / tempo.value)
let autoStopTimerId = null

// Vastleggen op het moment zelf: zo blijft de ring van déze opname kloppen
// (zelfde maten, zelfde lengte) ook als "Maten" of de BPM daarna verandert
// voor een volgende opname.
function markRecordingStarted(track) {
  track.recordingStartedAt = audioCtx.currentTime
  track.targetBars = loopBars.value
  track.targetSeconds = targetRecordingSeconds.value
  track.state = 'recording'
  recordingTimerId = setInterval(() => { track.recordingSeconds += 1 }, 1000)
  autoStopTimerId = setTimeout(() => stopRecordingAndSave(track), track.targetSeconds * 1000)
}

async function beginRecording(track) {
  micError.value = ''
  track.recordingSeconds = 0
  try {
    await recorder.start()
  } catch (err) {
    micError.value = err?.message || 'Kon de microfoon niet starten.'
    return
  }
  audioCtx = await getSharedAudioContext()
  if (audioCtx.state === 'suspended') await audioCtx.resume()
  if (!monitorOthersWhileRecording.value) setOthersMuted(track.track, true)
  markRecordingStarted(track)
}

// Alternatief voor het aftellen: het vakje "wapent" zich en wacht gewoon tot
// er echt geluid binnenkomt (via de AudioWorklet die toch al elk stukje
// vastlegt) — dus niet meer zelf precies op het juiste moment hoeven timen.
// De opname start op de exacte sample waar het geluid de drempel haalt.
function cancelArm(track) {
  recorder.cancel()
  setOthersMuted(track.track, false)
  track.state = 'empty'
  track.recordingSeconds = undefined
}

async function beginArmedRecording(track) {
  micError.value = ''
  track.recordingSeconds = 0
  track.state = 'armed'
  // Alles stilleggen tot je zelf geluid maakt: bij het geluid starten we niet
  // ergens midden in de cyclus, maar alles weer vanaf het begin, samen.
  if (running.value) {
    running.value = false
    stopAllVoices()
  }
  try {
    await recorder.start({ waitForSound: true, threshold: SOUND_THRESHOLD })
  } catch (err) {
    micError.value = err?.message || 'Kon de microfoon niet starten.'
    track.state = 'empty'
    return
  }
  recorder.onOnset = () => {
    if (track.state !== 'armed') return // ondertussen al geannuleerd/verwijderd
    running.value = true
    startAllVoices()
    if (!monitorOthersWhileRecording.value) setOthersMuted(track.track, true)
    markRecordingStarted(track)
  }
}

async function beginCountIn(track) {
  if (isRecording.value || countingTrack.value || isArmed.value) return
  // AudioContext alvast klaarzetten (en expliciet hervatten: een AudioContext
  // start/pauzeert gemakkelijk in 'suspended', en zonder deze resume() hoor
  // je dan niets terug — geen andere lagen, geen metronoom) zodat de
  // metronoom al tijdens het aftellen kan meeklikken, niet pas bij de opname.
  audioCtx = await getSharedAudioContext()
  if (audioCtx.state === 'suspended') await audioCtx.resume()
  if (autoStartOnSound.value) {
    // Bij wachten-op-geluid blijft álles stil (ook al spelende lagen en de
    // metronoom) tot je zelf geluid maakt — dat moment is wat alles
    // tegelijk, opnieuw vanaf het begin van de maat, laat beginnen.
    beginArmedRecording(track)
    return
  }
  // De echte bug: opnemen startte zelf nooit de al opgenomen/gegenereerde
  // lagen — dat gebeurde alleen via de losse Play-knop. Nu starten ze ook
  // mee zodra je begint met aftellen/opnemen, niet pas als je eerst Play drukt.
  if (!running.value) running.value = true
  startAllVoices()
  countingTrack.value = track
  const delaySeconds = nextSyncDelaySeconds()
  const countInStartedAt = performance.now()
  countdownValue.value = Math.max(1, Math.ceil(delaySeconds))
  countdownTimer = setInterval(() => {
    const remaining = delaySeconds - (performance.now() - countInStartedAt) / 1000
    countdownValue.value = Math.max(1, Math.ceil(remaining))
  }, 100)
  autoBeginTimerId = setTimeout(() => {
    clearInterval(countdownTimer)
    countdownTimer = null
    autoBeginTimerId = null
    const target = countingTrack.value
    countingTrack.value = null
    beginRecording(target)
  }, delaySeconds * 1000)
}

// De echte afspeelbuffer: het opgenomen origineel, eventueel met een handmatig
// stukje van begin/einde weggesneden (en opnieuw gladgestreken op het
// lusmoment) tegen een hapering die de automatische crossfade niet opving.
function getPlaybackBuffer(t) {
  const buffer = trackBuffers.get(t.track)
  if (!buffer || !audioCtx) return buffer
  if (!t.trimStartMs && !t.trimEndMs) return buffer
  return applyLoopCrossfade(applyTrim(buffer, audioCtx, t.trimStartMs || 0, t.trimEndMs || 0), audioCtx)
}

function startVoice(t) {
  if (!audioCtx || trackVoices.has(t.track)) return
  const buffer = getPlaybackBuffer(t)
  if (!buffer) return
  const gain = audioCtx.createGain()
  gain.gain.value = t.state === 'muted' ? 0 : (t.volume ?? 1)
  const analyser = audioCtx.createAnalyser()
  analyser.fftSize = 256
  gain.connect(analyser)
  analyser.connect(audioCtx.destination)
  const source = audioCtx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.connect(gain)
  source.start()
  trackVoices.set(t.track, {
    source, gain, analyser, data: new Uint8Array(analyser.frequencyBinCount), startedAt: audioCtx.currentTime, duration: buffer.duration,
  })
}

function stopVoice(trackNum) {
  const voice = trackVoices.get(trackNum)
  if (!voice) return
  try {
    voice.source.stop()
  } catch {
    // al gestopt
  }
  try {
    voice.source.disconnect()
    voice.gain.disconnect()
    voice.analyser.disconnect()
  } catch {
    // al losgekoppeld
  }
  trackVoices.delete(trackNum)
  delete trackLevels[trackNum]
  delete trackProgress[trackNum]
}

function stopAllVoices() {
  Array.from(trackVoices.keys()).forEach(stopVoice)
}

function startAllVoices() {
  tracks.forEach((t) => { if (trackBuffers.has(t.track)) startVoice(t) })
}

function setVoiceMuted(trackNum, muted) {
  const voice = trackVoices.get(trackNum)
  if (!voice) return
  const t = tracks.find((tt) => tt.track === trackNum)
  voice.gain.gain.value = muted ? 0 : (t?.volume ?? 1)
}

function setTrackVolume(t, value) {
  t.volume = value
  const voice = trackVoices.get(t.track)
  if (voice && t.state !== 'muted') voice.gain.gain.value = value
}

// Herstart de stem met de (opnieuw) bijgesneden buffer, en werkt de golfvorm
// bij zodat je ziet wat er nu echt afspeelt.
function setTrackTrim(t, which, ms) {
  if (which === 'start') t.trimStartMs = ms
  else t.trimEndMs = ms
  const buffer = getPlaybackBuffer(t)
  if (buffer) t.peaks = computePeaks(buffer)
  if (trackVoices.has(t.track)) {
    stopVoice(t.track)
    startVoice(t)
  }
}

// Keuze: andere lagen meehoren tijdens het opnemen, of niet (bijv. om niet
// afgeleid te worden). Dempt/herstelt elke andere laag's eigen volume, dus
// een laag die toch al gemute was blijft dat ook na het herstellen.
const monitorOthersWhileRecording = ref(true)
function setOthersMuted(exceptTrackNum, muted) {
  tracks.forEach((t) => {
    if (t.track === exceptTrackNum) return
    setVoiceMuted(t.track, muted || t.state === 'muted')
  })
}
// Ook live omschakelbaar tijdens een lopende opname, niet pas bij de volgende.
watch(monitorOthersWhileRecording, (on) => {
  if (recordingTrack.value) setOthersMuted(recordingTrack.value.track, !on)
})

async function stopRecordingAndSave(track) {
  if (recordingTimerId) {
    clearInterval(recordingTimerId)
    recordingTimerId = null
  }
  if (autoStopTimerId) {
    clearTimeout(autoStopTimerId)
    autoStopTimerId = null
  }
  setOthersMuted(track.track, false)
  try {
    const buffer = await recorder.stop()
    audioCtx = await getSharedAudioContext()
    trackBuffers.set(track.track, buffer)
    track.peaks = computePeaks(buffer)
    // Geen vaste maten-raster meer (de laag is zo lang als wat je insprak);
    // bars is hier alleen nog een geschat label op basis van het huidige tempo.
    track.bars = Math.max(1, Math.round(buffer.duration / ((4 * 60) / tempo.value)))
    track.state = 'playing'
    if (!running.value) running.value = true
    if (audioCtx.state === 'suspended') await audioCtx.resume()
    startVoice(track)
  } catch (err) {
    micError.value = err?.message || 'Opname mislukt.'
    track.state = 'empty'
  }
}

// Beat-generator: elk instrument dat de API teruggeeft wordt een eigen vakje
// en laag (dezelfde `tracks`, dus Vakjes- en Lagen-weergave krijgen hem allebei).
const genError = ref('')
async function importGeneratedBeat(job) {
  if (!job?.stems?.length) return
  genError.value = ''
  audioCtx = await getSharedAudioContext()
  for (const stem of job.stems) {
    const slot = claimTrackSlot()
    if (!slot) {
      genError.value = 'Niet alle instrumenten pasten erbij: hooguit 6 lagen tegelijk.'
      break
    }
    try {
      const res = await fetch(stemUrl(job.id, stem.instrument))
      if (!res.ok) throw new Error(`Kon ${instrumentLabel(stem.instrument)} niet ophalen.`)
      const arrayBuffer = await res.arrayBuffer()
      const buffer = await audioCtx.decodeAudioData(arrayBuffer)
      trackBuffers.set(slot.track, buffer)
      slot.name = instrumentLabel(stem.instrument)
      slot.peaks = computePeaks(buffer)
      slot.bars = job.bars
      slot.state = 'playing'
      if (!running.value) running.value = true
      if (audioCtx.state === 'suspended') await audioCtx.resume()
      startVoice(slot)
    } catch (err) {
      genError.value = err?.message || 'Kon de gegenereerde beat niet laden.'
    }
  }
}

// Tik op een leeg vakje: aftellen, dan opnemen. Nogmaals tikken tijdens het
// aftellen: annuleren. Tik op opnemen: stoppen, de laag speelt voortaan mee.
// Tik op speelt/uit: mute-toggle.
function onPadTap(t) {
  if (countingTrack.value === t) {
    cancelCountIn()
  } else if (t.state === 'armed') {
    cancelArm(t)
  } else if (t.state === 'empty') {
    beginCountIn(t)
  } else if (t.state === 'recording') {
    stopRecordingAndSave(t)
  } else if (t.state === 'overdub') {
    t.state = 'playing'
  } else if (t.state === 'playing') {
    t.state = 'muted'
    setVoiceMuted(t.track, true)
  } else if (t.state === 'muted') {
    t.state = 'playing'
    setVoiceMuted(t.track, false)
  }
}

// Wis de opname van een laag: stopt een eventuele opname/weergave en zet het
// vakje weer leeg, zodat je opnieuw kunt inspelen (brand voice: "Undo layer").
function deleteTrack(t) {
  if (t.state === 'empty') return
  if (t.state === 'recording' || t.state === 'armed') {
    if (recordingTimerId) {
      clearInterval(recordingTimerId)
      recordingTimerId = null
    }
    if (autoStopTimerId) {
      clearTimeout(autoStopTimerId)
      autoStopTimerId = null
    }
    recorder.cancel()
    setOthersMuted(t.track, false)
  }
  if (countingTrack.value === t) cancelCountIn()
  stopVoice(t.track)
  trackBuffers.delete(t.track)
  t.name = ''
  t.state = 'empty'
  t.bars = undefined
  t.peaks = undefined
  t.soloed = false
  t.volume = 1
  t.trimStartMs = 0
  t.trimEndMs = 0
  t.recordingSeconds = undefined
  t.recordingStartedAt = undefined
  t.targetBars = undefined
  t.targetSeconds = undefined
  delete trackProgress[t.track]
}

function toggleRecord() {
  if (countingTrack.value) {
    cancelCountIn()
    return
  }
  if (armedTrack.value) {
    cancelArm(armedTrack.value)
    return
  }
  if (recordingTrack.value) {
    stopRecordingAndSave(recordingTrack.value)
    return
  }
  const empty = tracks.find((t) => t.state === 'empty')
  if (empty) beginCountIn(empty)
}

function toggleOverdub() {
  if (overdubTrack.value) {
    overdubTrack.value.state = 'playing'
    return
  }
  const playing = tracks.find((t) => t.state === 'playing')
  if (playing) playing.state = 'overdub'
}

async function togglePlay() {
  // Ook zonder lagen moet de klok (en dus de metronoom) kunnen starten.
  audioCtx = await getSharedAudioContext()
  running.value = !running.value
  if (running.value) {
    await audioCtx.resume()
    startAllVoices()
  } else {
    await audioCtx.suspend()
  }
}

function stopAll() {
  running.value = false
  tick.value = 0
  stopAllVoices()
}

async function playWholeSong() {
  audioCtx = await getSharedAudioContext()
  tick.value = 0
  running.value = true
  await audioCtx.resume()
  startAllVoices()
}

// ---- Toets 1-6 neemt de bijbehorende laag op, R doorloopt opnemen /
// afspelen / overdub, Esc annuleert het aftellen, spatie speelt het hele
// nummer (design jam, R2). ----
// Niet ingrijpen terwijl je in een tekstveld typt (bijv. de omschrijving bij
// de beat-generator) — anders start spatie daar "hele nummer" i.p.v. een spatie.
function isTypingTarget(el) {
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

function onKeydown(e) {
  if (isTypingTarget(e.target)) return
  if (e.key === ' ') {
    e.preventDefault()
    playWholeSong()
  } else if (e.key === 'Escape') {
    cancelCountIn()
    if (armedTrack.value) cancelArm(armedTrack.value)
  } else if (e.key.toLowerCase() === 'r') {
    toggleRecord()
  } else if (e.key >= '1' && e.key <= '6') {
    const t = tracks[Number(e.key) - 1]
    if (t) onPadTap(t)
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  cancelCountIn()
  if (recordingTimerId) clearInterval(recordingTimerId)
  if (autoStopTimerId) clearTimeout(autoStopTimerId)
  stopAllVoices()
  releaseMicStream()
  metronome?.dispose()
})

// ---- Pads / lagen weergave ----
const view = ref('pads')
const viewOptions = [{ value: 'pads', label: 'Vakjes' }, { value: 'lanes', label: 'Lagen' }]

function padLabel(t) {
  if (countingTrack.value === t) return `Start over ${countdownValue.value}…`
  if (t.state === 'armed') return 'Wacht op geluid…'
  return t.state === 'empty' ? 'Tik om op te nemen' : t.name
}

// De ring verdeelt zich naar het eigen aantal maten van déze laag (hoe hij
// echt is opgenomen), niet naar de huidige "Maten"-instelling — anders klopt
// de verdeling niet meer zodra je die later voor een volgende opname wijzigt.
function padBarMarkers(t) {
  if (t.state === 'recording') return t.targetBars || loopBars.value
  return t.bars || loopBars.value
}
</script>

<template>
  <div class="min-vh-100 d-flex flex-column bg-body text-body">
    <!-- Top bar -->
    <header class="border-bottom bg-body-tertiary">
      <div class="container-xl py-2 d-flex align-items-center gap-3">
        <span class="d-inline-flex align-items-center justify-content-center rounded-3 bg-primary text-dark fw-bold" style="width:2.25rem;height:2.25rem">omb</span>
        <span class="fw-bold fs-5 flex-grow-1">One Man Band</span>
        <Switch v-model="metronomeOn" label="Metronoom" />
        <Switch v-model="monitorOthersWhileRecording" label="Andere lagen horen tijdens opnemen" />
        <Switch v-model="autoStartOnSound" label="Start opnemen bij geluid" />
        <BeatCounter :bar="bar" :beat="beat" :sixteenth="sixteenth" :bpm="tempo" :running="running" />
      </div>
    </header>

    <main class="container-xl py-4 d-flex flex-column gap-4 flex-grow-1">
      <!-- AI-begeleiding: beat genereren om bij te spelen, achter een knopje -->
      <section>
        <Button
          variant="secondary"
          size="sm"
          :icon="showBeatGenerator ? 'chevron-down' : 'chevron-right'"
          @click="showBeatGenerator = !showBeatGenerator"
        >
          Beat genereren (AI-begeleiding)
        </Button>
        <div v-if="showBeatGenerator" class="mt-3">
          <BeatGeneratorPanel @generated="importGeneratedBeat" />
        </div>
      </section>

      <div v-if="micError" class="alert alert-warning py-2 small mb-0">{{ micError }}</div>
      <div v-if="genError" class="alert alert-warning py-2 small mb-0">{{ genError }}</div>

      <!-- Tijdlijn: songdelen als blokken achter elkaar -->
      <section>
        <div class="d-flex align-items-end justify-content-between gap-3 mb-2">
          <h2 class="h6 text-uppercase text-body-secondary fw-semibold mb-0">Songdelen</h2>
          <div class="d-flex align-items-end gap-3">
            <TempoField v-model="tempo" @tap="onTapTempo" />
            <div class="d-flex align-items-center gap-2">
              <span class="small text-body-secondary">Maten</span>
              <SegmentedControl v-model="loopBars" :options="loopBarOptions" label="Maten per loop" size="sm" />
            </div>
            <SegmentedControl v-model="view" :options="viewOptions" label="Weergave" size="sm" />
          </div>
        </div>
        <div class="d-flex gap-2 flex-wrap">
          <button
            v-for="part in songParts"
            :key="part.id"
            type="button"
            class="btn text-start omb-part"
            :class="part.id === activePartId ? 'border-primary border-2 bg-body-secondary' : 'border bg-body-tertiary'"
            @click="activePartId = part.id"
          >
            <span class="d-flex align-items-center justify-content-between gap-3">
              <span class="fw-medium">{{ part.name }}</span>
              <span v-if="part.repeat > 1" class="font-monospace small text-body-secondary">&times;{{ part.repeat }}</span>
            </span>
            <span class="omb-part-line mt-2 d-block rounded-pill bg-body-secondary overflow-hidden position-relative">
              <template v-if="part.id === activePartId">
                <span class="d-block h-100 bg-primary" :style="{ width: (running ? loopProgress * 100 : 0) + '%' }" />
                <span
                  v-for="i in (loopBars - 1)"
                  :key="i"
                  class="position-absolute top-0 bottom-0 bg-body-secondary"
                  :style="{ width: '1px', left: (i / loopBars) * 100 + '%' }"
                />
              </template>
            </span>
          </button>
          <button type="button" class="btn omb-part omb-part-add d-flex align-items-center justify-content-center text-body-secondary" aria-label="Songdeel toevoegen" @click="addPart">
            +
          </button>
        </div>
        <p class="small text-body-secondary mt-2 mb-0">
          Opnemen stopt automatisch na {{ loopBars }} {{ loopBars === 1 ? 'maat' : 'maten' }} ({{ targetRecordingSeconds.toFixed(1) }} s bij {{ tempo }} BPM)
          &middot; Toets 1&ndash;6 neemt een laag op &middot; R: opnemen / afspelen / overdub &middot; Esc annuleert het aftellen &middot; Spatie speelt het hele nummer
        </p>
      </section>

      <!-- Vakjes of lagen -->
      <section class="flex-grow-1">
        <div v-if="view === 'pads'" class="d-flex flex-wrap gap-4">
          <div v-for="t in tracks" :key="t.track" class="position-relative">
            <LoopPad
              :track="t.track"
              :state="t.state"
              :label="padLabel(t)"
              :bars="t.bars"
              :elapsed="t.state === 'recording' ? t.recordingSeconds : undefined"
              :progress="t.state !== 'empty' ? (trackProgress[t.track] || 0) : 0"
              :bar-markers="padBarMarkers(t)"
              @click="onPadTap(t)"
            />
            <IconButton
              v-if="t.state !== 'empty'"
              icon="trash"
              label="Wis deze laag"
              variant="secondary"
              size="sm"
              class="position-absolute top-0 end-0"
              style="transform: translate(20%, -20%)"
              @click.stop="deleteTrack(t)"
            />
          </div>
          <button
            v-if="tracks.length < 6"
            type="button"
            class="btn omb-pad-add rounded-circle d-flex flex-column align-items-center justify-content-center text-body-secondary gap-1"
            style="width:128px;height:128px"
            aria-label="Laag toevoegen"
            @click="addTrack"
          >
            <span class="fs-3 lh-1">+</span>
            <span class="small">Laag</span>
          </button>
        </div>
        <div v-else class="d-flex flex-column gap-2">
          <TrackLane
            v-for="t in tracks"
            :key="t.track"
            :track="t.track"
            :name="t.name"
            :state="t.state"
            :bars="t.bars"
            :peaks="t.peaks"
            :level="trackLevels[t.track]"
            :progress="trackProgress[t.track]"
            :volume="t.volume"
            :trim-start-ms="t.trimStartMs"
            :trim-end-ms="t.trimEndMs"
            :muted="t.state === 'muted'"
            :soloed="t.soloed"
            @mute="onPadTap(t)"
            @solo="t.soloed = !t.soloed"
            @rename="t.name = $event"
            @delete="deleteTrack(t)"
            @volume="setTrackVolume(t, $event)"
            @trim-start="setTrackTrim(t, 'start', $event)"
            @trim-end="setTrackTrim(t, 'end', $event)"
          />
          <button
            v-if="tracks.length < 6"
            type="button"
            class="btn omb-lane-add d-flex align-items-center justify-content-center gap-2 text-body-secondary"
            @click="addTrack"
          >
            <span aria-hidden="true">+</span> Laag toevoegen
          </button>
        </div>
      </section>
    </main>

    <!-- Transport -->
    <footer class="border-top bg-body-tertiary">
      <div class="container-xl py-3 d-flex align-items-center gap-3">
        <div class="d-flex align-items-center gap-3 mx-auto">
          <TransportButton
            kind="record"
            label="Opnemen"
            :active="isRecording || !!countingTrack || isArmed"
            :armed="!!countingTrack || isArmed"
            :counting="countingTrack ? countdownValue : null"
            :bpm="tempo"
            @click="toggleRecord"
          />
          <TransportButton kind="overdub" label="Overdub" :active="isOverdubbing" @click="toggleOverdub" />
          <TransportButton kind="play" label="Afspelen" :active="running" @click="togglePlay" />
          <TransportButton kind="stop" label="Stop" size="sm" @click="stopAll" />
        </div>
        <button type="button" class="btn btn-outline-secondary d-inline-flex align-items-center gap-2" @click="playWholeSong">
          <span aria-hidden="true">&#9654;</span> hele nummer
        </button>
        <IconButton icon="sliders" label="Sessie-instellingen" variant="ghost" />
      </div>
    </footer>
  </div>
</template>

<style scoped>
/* Bootstrap has no "block with a progress line under it" primitive — the one
   bit of custom CSS the song-part timeline needs. */
.omb-part {
  min-width: 112px;
  padding: .625rem .875rem;
}
.omb-part-line {
  height: 3px;
}
.omb-part-add {
  min-width: 44px;
  border-style: dashed;
}
.omb-pad-add {
  border: 2px dashed var(--bs-border-color);
  background: transparent;
}
.omb-pad-add:hover {
  background-color: var(--bs-tertiary-bg);
}
.omb-lane-add {
  border: 2px dashed var(--bs-border-color);
  background: transparent;
  padding: .625rem;
  border-radius: var(--bs-border-radius);
  min-height: 44px;
}
.omb-lane-add:hover {
  background-color: var(--bs-tertiary-bg);
}
</style>
