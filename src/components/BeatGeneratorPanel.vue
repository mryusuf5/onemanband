<script setup>
import { computed, onUnmounted, reactive, ref } from 'vue'
import {
  Badge, Button, Checkbox, Slider, TextField,
} from '../components'
import { BeatApiError, createBeat, pollBeat } from '../api/beatApi'
import { INSTRUMENT_LABELS, instrumentLabel } from '../api/beatLabels'

// Genres uit het contract (BeatGenreName); blues en slowblues swingen in
// triolen (shuffle), zie docs/api/beat-generator.md.
const GENRES = [
  { value: 'blues', label: 'Blues' },
  { value: 'slowblues', label: 'Slow blues' },
  { value: 'funk', label: 'Funk' },
  { value: 'rock', label: 'Rock' },
  { value: 'hiphop', label: 'Hiphop' },
  { value: 'house', label: 'House' },
]

// BeatPartName: wat de server als instrument kent voor instruments/stems.
const INSTRUMENTS = Object.entries(INSTRUMENT_LABELS).map(([value, label]) => ({ value, label }))

const STATUS = {
  queued: { label: 'In de wachtrij', tone: 'neutral', pulse: false },
  generating: { label: 'Patroon maken', tone: 'neutral', pulse: true },
  rendering: { label: 'Opnemen', tone: 'overdub', pulse: true },
  done: { label: 'Klaar', tone: 'play', pulse: false },
  failed: { label: 'Mislukt', tone: 'record', pulse: false },
}

// Begeleiding voor een gitarist is de voorbeeldaanvraag uit het contract:
// blues in E-mineur met drums, bas, piano en orgel, zonder gitaar.
const prompt = ref('')
const genre = ref('blues')
const instruments = reactive({ drums: true, bass: true, piano: true, organ: true, guitar: false })
const bpm = ref(84)
const bars = ref(4)

const selectedInstruments = computed(() => INSTRUMENTS.map((i) => i.value).filter((v) => instruments[v]))
// Bas, piano, orgel en gitaar hebben een toonsoort nodig; e-mineur is de
// enige die de API kent (BeatKeyName), dus die sturen we vanzelf mee.
const needsKey = computed(() => selectedInstruments.value.some((v) => v !== 'drums'))
const loopSeconds = computed(() => (bars.value * 4 * 60) / bpm.value)
const loopTooLong = computed(() => loopSeconds.value > 60)

const job = ref(null)
const submitting = ref(false)
const errorMessage = ref('')
const fieldErrors = reactive({})
const statusInfo = computed(() => (job.value ? STATUS[job.value.status] : null))

const canSubmit = computed(() => selectedInstruments.value.length > 0 && !loopTooLong.value && !submitting.value)

const emit = defineEmits(['generated'])
let pollController = null

async function submit() {
  if (!canSubmit.value) return
  pollController?.abort()
  errorMessage.value = ''
  Object.keys(fieldErrors).forEach((k) => delete fieldErrors[k])
  submitting.value = true
  job.value = null

  try {
    const payload = {
      genre: genre.value,
      bpm: bpm.value,
      bars: bars.value,
      instruments: selectedInstruments.value,
    }
    const trimmedPrompt = prompt.value.trim()
    if (trimmedPrompt) payload.prompt = trimmedPrompt
    if (needsKey.value) payload.key = 'e-minor'

    const accepted = await createBeat(payload)
    job.value = accepted
    pollController = new AbortController()
    const finalJob = await pollBeat(accepted.id, {
      onUpdate: (j) => { job.value = j },
      signal: pollController.signal,
    })
    job.value = finalJob

    if (finalJob.status === 'done' && finalJob.stems.length > 0) {
      emit('generated', finalJob)
    }
  } catch (err) {
    if (err?.name === 'AbortError') return
    if (err instanceof BeatApiError) {
      errorMessage.value = err.message
      Object.assign(fieldErrors, err.errors)
    } else {
      errorMessage.value = err?.message || 'Er ging iets mis.'
    }
  } finally {
    submitting.value = false
  }
}

onUnmounted(() => pollController?.abort())
</script>

<template>
  <section class="border rounded-4 bg-body-tertiary p-3 p-md-4">
    <div class="d-flex align-items-center justify-content-between mb-3 gap-2">
      <h2 class="h6 text-uppercase text-body-secondary fw-semibold mb-0">Beat genereren</h2>
      <Badge v-if="statusInfo" :tone="statusInfo.tone" dot :pulse="statusInfo.pulse">{{ statusInfo.label }}</Badge>
    </div>

    <div class="row g-3">
      <div class="col-12">
        <TextField v-model="prompt" label="Omschrijving" hint="Optioneel, hooguit 200 tekens" maxlength="200" placeholder="bijv. rustige shuffle met veel ruimte voor een gitaarsolo" />
        <div v-if="fieldErrors.prompt" class="text-danger small mt-1">{{ fieldErrors.prompt[0] }}</div>
      </div>

      <div class="col-12">
        <span class="form-label text-uppercase small fw-semibold text-body-secondary d-block">Genre</span>
        <div class="d-flex flex-wrap gap-2">
          <button
            v-for="g in GENRES"
            :key="g.value"
            type="button"
            class="btn btn-sm rounded-pill"
            :class="genre === g.value ? 'btn-primary' : 'btn-outline-secondary'"
            :aria-pressed="genre === g.value"
            @click="genre = g.value"
          >
            {{ g.label }}
          </button>
        </div>
        <div v-if="fieldErrors.genre" class="text-danger small mt-1">{{ fieldErrors.genre[0] }}</div>
      </div>

      <div class="col-sm-6">
        <span class="form-label text-uppercase small fw-semibold text-body-secondary d-block">Toonsoort</span>
        <span class="btn btn-sm rounded-pill btn-primary disabled">E mineur</span>
        <div class="form-text">Voorlopig de enige toonsoort; nodig voor bas, piano, orgel en gitaar.</div>
      </div>

      <div class="col-sm-6">
        <span class="form-label text-uppercase small fw-semibold text-body-secondary d-block">Instrumenten</span>
        <div class="d-flex flex-wrap column-gap-4 row-gap-1">
          <Checkbox v-for="i in INSTRUMENTS" :key="i.value" v-model="instruments[i.value]" :label="i.label" />
        </div>
        <div v-if="selectedInstruments.length === 0" class="text-danger small mt-1">Kies minstens één instrument.</div>
        <div v-else-if="fieldErrors.instruments" class="text-danger small mt-1">{{ fieldErrors.instruments[0] }}</div>
      </div>

      <div class="col-sm-6">
        <Slider v-model="bpm" label="Tempo" :min="40" :max="240" :format="(v) => `${v} BPM`" />
        <div v-if="fieldErrors.bpm" class="text-danger small mt-1">{{ fieldErrors.bpm[0] }}</div>
      </div>

      <div class="col-sm-6">
        <Slider v-model="bars" label="Maten" :min="1" :max="12" :format="(v) => v + (v === 1 ? ' maat' : ' maten')" />
        <div v-if="loopTooLong" class="text-danger small mt-1">
          Loop duurt {{ loopSeconds.toFixed(1) }} s; hooguit 60 s. Minder maten of een hoger tempo.
        </div>
        <div v-else-if="fieldErrors.bars" class="text-danger small mt-1">{{ fieldErrors.bars[0] }}</div>
      </div>
    </div>

    <div class="d-flex align-items-center gap-3 mt-3">
      <Button variant="primary" :loading="submitting" :disabled="!canSubmit" @click="submit">Beat genereren</Button>
      <span class="small text-body-secondary font-monospace">{{ loopSeconds.toFixed(1) }} s</span>
    </div>

    <div v-if="errorMessage" class="alert alert-danger mt-3 mb-0 py-2 small">{{ errorMessage }}</div>

    <div v-if="job && job.status === 'done' && job.stems.length > 0" class="alert alert-success mt-3 mb-0 py-2 small">
      Toegevoegd als eigen vakje en laag per instrument: {{ job.stems.map((s) => instrumentLabel(s.instrument)).join(', ') }}.
      Bekijk en mix ze hieronder bij Vakjes / Lagen.
    </div>
    <div v-else-if="job && job.status === 'failed'" class="mt-3 small text-body-secondary">
      Deze beat is mislukt. Probeer het nog eens, eventueel met een andere omschrijving.
    </div>
  </section>
</template>
