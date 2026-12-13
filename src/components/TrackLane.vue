<script setup>
import { computed } from 'vue'
import TrackChip from './TrackChip.vue'
import Badge from './Badge.vue'
import Knob from './Knob.vue'
import LevelMeter from './LevelMeter.vue'
import IconButton from './IconButton.vue'
import Tooltip from './Tooltip.vue'

// One row in the mixer: the loop's chip, name, waveform and per-loop
// transport (volume/mute/solo/level). The app owns the audio; this only draws state.
const props = defineProps({
  track: { type: Number, default: 1 },
  name: { type: String, default: '' },
  state: { type: String, default: 'playing' }, // empty | recording | overdub | playing | muted
  progress: { type: Number, default: undefined },
  bars: { type: Number, default: undefined },
  // Echte golfvorm (piekwaarden 0-1) van de opgenomen laag; zonder opname een
  // vlakke lijn, nooit een verzonnen patroon.
  peaks: { type: Array, default: undefined },
  level: { type: Number, default: undefined },
  volume: { type: Number, default: 1 },
  trimStartMs: { type: Number, default: 0 },
  trimEndMs: { type: Number, default: 0 },
  muted: { type: Boolean, default: false },
  soloed: { type: Boolean, default: false },
})

defineEmits(['mute', 'solo', 'rename', 'delete', 'volume', 'trim-start', 'trim-end'])

const trackIndex = computed(() => ((Math.max(1, props.track) - 1) % 6) + 1)

const FLAT_PEAKS = Array(64).fill(0.05)
const peaksData = computed(() => (props.peaks && props.peaks.length ? props.peaks : FLAT_PEAKS))
function barHeight(v) {
  return Math.max(2, v * (36 - 4))
}

const laneBorderClass = computed(() => {
  if (props.state === 'recording' || props.state === 'armed') return 'border-danger'
  if (props.state === 'overdub') return 'border-warning'
  return ''
})
const waveColor = computed(() => {
  if (props.state === 'recording' || props.state === 'armed') return 'var(--bs-danger)'
  if (props.state === 'overdub') return 'var(--bs-warning)'
  return `var(--bs-track-${trackIndex.value})`
})

// Voortgang via de golfvorm zelf: het gespeelde deel blijft in de trackkleur,
// wat nog komt dimt naar de neutrale omtrekkleur — zo is in één oogopslag te
// zien hoe ver je bent, zonder los progress-element.
const playedBars = computed(() => (
  props.progress != null ? Math.round(Math.min(1, Math.max(0, props.progress)) * peaksData.value.length) : null
))
function barFill(index) {
  if (playedBars.value == null) return waveColor.value
  return index < playedBars.value ? waveColor.value : 'var(--bs-border-color)'
}
</script>

<template>
  <div class="d-flex align-items-center gap-3 p-2 rounded-3 bg-body-secondary border" :class="laneBorderClass">
    <TrackChip :track="track" />
    <div class="d-flex flex-column align-items-start gap-1" style="min-width: 88px; max-width: 150px">
      <input
        type="text"
        class="form-control form-control-sm border-0 bg-transparent p-0 small fw-medium"
        :class="{ 'text-body-secondary': muted }"
        :value="name"
        :placeholder="'Loop ' + track"
        :aria-label="'Naam voor loop ' + track"
        @input="$emit('rename', $event.target.value)"
      >
      <Badge v-if="state === 'recording'" tone="record" dot pulse>Rec</Badge>
      <Badge v-else-if="state === 'armed'" tone="record" dot pulse>Wacht op geluid</Badge>
      <Badge v-else-if="state === 'overdub'" tone="overdub" dot pulse>Overdub</Badge>
      <span v-else class="font-monospace small text-body-secondary">{{ bars ? bars + (bars === 1 ? ' bar' : ' bars') : '' }}</span>
    </div>
    <div class="position-relative flex-grow-1" style="height: 36px" aria-hidden="true">
      <svg :viewBox="`0 0 ${peaksData.length * 3} 36`" preserveAspectRatio="none" class="w-100 h-100" :class="{ 'opacity-25': muted }">
        <rect v-for="(v, i) in peaksData" :key="i" :x="i * 3" :y="(36 - barHeight(v)) / 2" width="2" :height="barHeight(v)" rx="1" :fill="barFill(i)" />
      </svg>
      <span
        v-if="progress != null && state !== 'empty'"
        class="position-absolute top-0 bottom-0 bg-body-emphasis"
        style="width: 2px"
        :style="{ left: Math.min(1, Math.max(0, progress)) * 100 + '%' }"
      />
    </div>
    <div class="d-flex align-items-center gap-2">
      <Knob
        v-if="state !== 'empty'"
        :model-value="volume"
        label="Volume"
        :min="0"
        :max="1"
        :reset-value="1"
        :format="(v) => Math.round(v * 100) + '%'"
        :track="track"
        :size="40"
        @update:model-value="$emit('volume', $event)"
      />
      <LevelMeter v-if="level != null" :level="muted ? 0 : level" orientation="vertical" :segments="10" :length="32" :label="'Loop ' + track + ' level'" />
      <div
        v-if="state !== 'empty' && state !== 'recording' && state !== 'armed'"
        class="d-flex flex-column gap-1"
        style="width: 92px"
        title="Snij een stukje van begin/einde weg als het lusmoment nog hapert"
      >
        <div class="d-flex align-items-center justify-content-between gap-1 small text-body-secondary">
          <span>Begin</span>
          <input
            type="number"
            class="form-control form-control-sm font-monospace p-0 px-1 text-end"
            style="width: 3.4rem; height: 1.3rem"
            min="0"
            max="2000"
            step="1"
            :value="trimStartMs"
            :aria-label="'Begin van loop ' + track + ' bijsnijden in milliseconden'"
            @change="$emit('trim-start', Math.max(0, Number($event.target.value) || 0))"
          >
        </div>
        <input
          type="range"
          class="form-range"
          min="0"
          max="100"
          step="1"
          :value="trimStartMs"
          :aria-label="'Begin van loop ' + track + ' bijsnijden'"
          @input="$emit('trim-start', Number($event.target.value))"
        >
        <div class="d-flex align-items-center justify-content-between gap-1 small text-body-secondary">
          <span>Einde</span>
          <input
            type="number"
            class="form-control form-control-sm font-monospace p-0 px-1 text-end"
            style="width: 3.4rem; height: 1.3rem"
            min="0"
            max="2000"
            step="1"
            :value="trimEndMs"
            :aria-label="'Einde van loop ' + track + ' bijsnijden in milliseconden'"
            @change="$emit('trim-end', Math.max(0, Number($event.target.value) || 0))"
          >
        </div>
        <input
          type="range"
          class="form-range"
          min="0"
          max="100"
          step="1"
          :value="trimEndMs"
          :aria-label="'Einde van loop ' + track + ' bijsnijden'"
          @input="$emit('trim-end', Number($event.target.value))"
        >
      </div>
      <Tooltip content="Mute: demp deze laag, de rest blijft spelen" shortcut="M">
        <button type="button" class="btn btn-sm" :class="muted ? 'btn-secondary' : 'btn-outline-secondary'" :aria-pressed="muted" :aria-label="'Mute loop ' + track" @click="$emit('mute')">M</button>
      </Tooltip>
      <Tooltip content="Solo: speel alleen deze laag, de rest wordt gedempt" shortcut="S">
        <button type="button" class="btn btn-sm" :class="soloed ? 'btn-primary' : 'btn-outline-secondary'" :aria-pressed="soloed" :aria-label="'Solo loop ' + track" @click="$emit('solo')">S</button>
      </Tooltip>
      <IconButton
        v-if="state !== 'empty'"
        icon="trash"
        label="Wis deze laag"
        size="sm"
        @click="$emit('delete')"
      />
      <slot name="menu" />
    </div>
  </div>
</template>
