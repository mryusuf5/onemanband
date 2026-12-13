<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'

// The round, tappable loop record/play pad. Loops are circles: the progress
// ring fills clockwise from 12 o'clock in the loop's own track colour.
const props = defineProps({
  track: { type: Number, default: 1 },
  state: { type: String, default: 'empty' }, // empty | recording | overdub | playing | muted
  progress: { type: Number, default: 0 },
  label: { type: String, default: '' },
  bars: { type: Number, default: undefined },
  size: { type: Number, default: 128 },
  elapsed: { type: Number, default: undefined }, // seconds, while state === 'recording'
  // Aantal maten in de huidige loop-cyclus: verdeelt de ring in gelijke
  // stukken (kerfjes), zodat je ziet in welke maat je zit terwijl je speelt.
  barMarkers: { type: Number, default: 1 },
})

defineOptions({ inheritAttrs: false })

const STATE_LABEL = {
  empty: 'empty', armed: 'waiting for sound', recording: 'recording', overdub: 'overdubbing', playing: 'playing', muted: 'muted',
}

const trackIndex = computed(() => ((Math.max(1, props.track) - 1) % 6) + 1)
const sw = 6
const r = computed(() => props.size / 2 - sw / 2 - 4)
const C = computed(() => 2 * Math.PI * r.value)

const ringColor = computed(() => {
  if (props.state === 'recording' || props.state === 'armed') return 'var(--bs-danger)'
  if (props.state === 'overdub') return 'var(--bs-warning)'
  if (props.state === 'muted') return 'var(--bs-secondary-color)'
  return `var(--bs-track-${trackIndex.value})`
})
const grooveColor = computed(() => (props.state === 'empty' ? 'var(--bs-tertiary-color)' : 'var(--bs-border-color)'))
const dashOffset = computed(() => C.value * (1 - (props.state === 'muted' ? 1 : Math.min(1, Math.max(0, props.progress)))))

// Kerfjes op elke maatgrens (0 = 12 uur, met de klok mee), uitgesneden in de
// ring door in de achtergrondkleur van het vakje te tekenen.
const barMarkerLines = computed(() => {
  const n = Math.max(1, Math.round(props.barMarkers) || 1)
  if (n <= 1) return []
  const cx = props.size / 2
  const cy = props.size / 2
  const inner = r.value - sw / 2 - 3
  const outer = r.value + sw / 2 + 3
  const lines = []
  for (let i = 1; i < n; i++) {
    const angle = (i / n) * 2 * Math.PI
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    lines.push({ x1: cx + inner * cos, y1: cy + inner * sin, x2: cx + outer * cos, y2: cy + outer * sin })
  }
  return lines
})

function formatElapsed(seconds) {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s < 10 ? '0' : ''}${s}`
}

const statusText = computed(() => {
  if (props.state === 'recording') return props.elapsed != null ? `REC ${formatElapsed(props.elapsed)}` : 'REC'
  if (props.state === 'armed') return 'WACHT…'
  if (props.state === 'overdub') return 'DUB'
  if (props.state === 'muted') return 'MUTED'
  return props.bars ? props.bars + (props.bars === 1 ? ' bar' : ' bars') : ''
})
const statusClass = computed(() => {
  if (props.state === 'recording' || props.state === 'armed') return 'text-danger'
  if (props.state === 'overdub') return 'text-warning'
  return 'text-body-secondary'
})
const ariaLabel = computed(
  () => `Loop ${props.track}${props.label ? ', ' + props.label : ''}, ${STATE_LABEL[props.state] || props.state}`,
)
</script>

<template>
  <button
    type="button"
    v-bind="$attrs"
    class="btn rounded-circle bg-body-secondary text-body position-relative p-0 d-flex align-items-center justify-content-center omb-pad"
    :class="'omb-pad-' + state"
    :style="{ width: size + 'px', height: size + 'px' }"
    :aria-label="ariaLabel"
  >
    <svg
      :viewBox="`0 0 ${size} ${size}`"
      class="position-absolute top-0 start-0 w-100 h-100"
      style="transform: rotate(-90deg)"
      aria-hidden="true"
    >
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="r"
        fill="none"
        :stroke="grooveColor"
        :stroke-width="sw"
        :stroke-dasharray="state === 'empty' ? '4 6' : undefined"
      />
      <circle
        v-if="state !== 'empty'"
        :cx="size / 2"
        :cy="size / 2"
        :r="r"
        fill="none"
        :stroke="ringColor"
        :stroke-width="sw"
        stroke-linecap="round"
        :stroke-dasharray="C"
        :stroke-dashoffset="dashOffset"
        style="transition: stroke-dashoffset 0.1s linear"
      />
      <line
        v-for="(ln, i) in barMarkerLines"
        :key="i"
        :x1="ln.x1"
        :y1="ln.y1"
        :x2="ln.x2"
        :y2="ln.y2"
        stroke="var(--bs-secondary-bg)"
        stroke-width="2"
      />
    </svg>
    <span class="position-relative d-flex flex-column align-items-center gap-1 px-2 text-center" style="max-width: 72%">
      <template v-if="state === 'empty'">
        <Icon name="plus" :size="24" />
        <span class="small text-body-secondary text-truncate">{{ label || 'Tap to record' }}</span>
      </template>
      <template v-else>
        <span class="font-monospace fw-medium fs-3">{{ track }}</span>
        <span v-if="label" class="small text-body-secondary text-truncate">{{ label }}</span>
        <span class="font-monospace small" :class="statusClass">{{ statusText }}</span>
      </template>
    </span>
  </button>
</template>

<style scoped>
/* Bootstrap's .btn hover/active states are tuned for its own color utilities,
   not for a bg-body-secondary base, so the pad's press feedback is custom. */
.omb-pad:hover {
  background-color: var(--bs-tertiary-bg);
}
.omb-pad:active {
  transform: scale(0.97);
}
.omb-pad-armed {
  animation: omb-pad-armed-pulse 1.1s ease-in-out infinite;
}
@keyframes omb-pad-armed-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.55; }
}
</style>
