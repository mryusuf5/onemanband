<script setup>
import { computed } from 'vue'

// The big round record / overdub / play / stop buttons — the most important
// controls in One Man Band. This component only shows state; the app wires
// the audio.
const props = defineProps({
  kind: { type: String, required: true }, // record | overdub | play | stop
  active: { type: Boolean, default: false },
  armed: { type: Boolean, default: false },
  bpm: { type: Number, default: undefined },
  size: { type: String, default: 'md' }, // md | sm
  label: { type: String, default: '' },
  // Aftellen (design jam, knop-variant 26): bij `kind="record"` het getal
  // i.p.v. de stip tonen, 3 → 2 → 1.
  counting: { type: Number, default: null },
})

defineOptions({ inheritAttrs: false })

const DEFAULT_LABEL = { record: 'Record', overdub: 'Overdub', play: 'Play', stop: 'Stop' }

const restTextClass = {
  record: 'text-danger',
  overdub: 'text-warning',
  play: 'text-primary',
  stop: 'text-body',
}

const activeClass = {
  record: 'btn-danger border-0',
  overdub: 'btn-warning border-0',
  play: 'btn-primary border-0',
  stop: 'btn-dark border-0',
}

const variantClass = computed(() =>
  props.active
    ? activeClass[props.kind]
    : `border bg-body-secondary ${restTextClass[props.kind]}`,
)

const glyphSize = computed(() => (props.size === 'sm' ? 20 : 26))

const style = computed(() => (props.bpm ? { '--bpm': props.bpm } : undefined))
</script>

<template>
  <button
    type="button"
    v-bind="$attrs"
    class="btn transport-btn rounded-circle d-inline-grid p-0 position-relative"
    :class="[variantClass, { 'transport-btn-sm': size === 'sm', 'is-armed': armed }]"
    :style="style"
    :aria-label="label || DEFAULT_LABEL[kind]"
    :title="label || DEFAULT_LABEL[kind]"
    :aria-pressed="active"
  >
    <svg :width="glyphSize" :height="glyphSize" viewBox="0 0 24 24" aria-hidden="true">
      <text
        v-if="kind === 'record' && counting"
        x="12"
        y="12.5"
        text-anchor="middle"
        dominant-baseline="middle"
        font-size="13"
        font-weight="700"
        fill="currentColor"
      >{{ counting }}</text>
      <circle v-else-if="kind === 'record'" cx="12" cy="12" r="7" fill="currentColor" />
      <path
        v-else-if="kind === 'play'"
        d="M8 5.2v13.6L19 12Z"
        fill="currentColor"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <rect v-else-if="kind === 'stop'" x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
      <template v-else>
        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.5" />
        <circle cx="12" cy="12" r="3.5" fill="currentColor" />
      </template>
    </svg>
  </button>
</template>

<style scoped>
/* Bootstrap has no fixed-diameter circle-button utility or count-in pulse —
   the two bits of custom CSS a transport control needs. */
.transport-btn {
  width: 4rem;
  height: 4rem;
  place-items: center;
}
.transport-btn-sm {
  width: 2.75rem;
  height: 2.75rem;
}
.transport-btn.is-armed::after {
  content: '';
  position: absolute;
  inset: -6px;
  border-radius: inherit;
  border: 2px solid var(--bs-danger);
  animation: omb-transport-pulse calc(60s / var(--bpm, 120)) ease-out infinite;
}
@keyframes omb-transport-pulse {
  from {
    opacity: 1;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(1.18);
  }
}
@media (prefers-reduced-motion: reduce) {
  .transport-btn.is-armed::after {
    animation: none;
    transform: scale(1.06);
  }
}
</style>
