<script setup>
import { computed, ref } from 'vue'

// A rotary control for compact settings (gain, pan, effects). No Bootstrap
// equivalent exists, so this is a custom SVG dial — drag up/down to turn
// (Shift = fine control), arrow keys / Page Up-Down / Home / End when
// focused, double-click resets to `resetValue`. See
// omb-design-system/components/Knob/README.md.
const props = defineProps({
  label: { type: String, required: true },
  min: { type: Number, default: 0 },
  max: { type: Number, default: 1 },
  step: { type: Number, default: null },
  format: { type: Function, default: null },
  resetValue: { type: Number, default: null },
  size: { type: Number, default: 56 },
  track: { type: Number, default: null },
  disabled: { type: Boolean, default: false },
})

// `defineModel`'s options object is hoisted at compile time and can't read
// `props`, so the min-as-default fallback lives in the `value` computed below.
const model = defineModel()
const value = computed(() => model.value ?? props.min)

const effectiveStep = computed(() => props.step ?? (props.max - props.min) / 100)

const sw = 4
const r = computed(() => props.size / 2 - sw / 2 - 1)
const c = computed(() => props.size / 2)
const C = computed(() => 2 * Math.PI * r.value)
const pctv = computed(() => (value.value - props.min) / (props.max - props.min))
const ang = computed(() => ((135 + 270 * pctv.value) * Math.PI) / 180)
const shown = computed(() => (props.format ? props.format(value.value) : `${Math.round(pctv.value * 100)}%`))

const trackColor = computed(() =>
  props.track ? `var(--bs-track-${((Math.max(1, props.track) - 1) % 6) + 1})` : 'var(--bs-primary)',
)

const tickInner = computed(() => ({
  x1: c.value + Math.cos(ang.value) * (r.value - 16),
  y1: c.value + Math.sin(ang.value) * (r.value - 16),
  x2: c.value + Math.cos(ang.value) * (r.value - 9),
  y2: c.value + Math.sin(ang.value) * (r.value - 9),
}))

function clamp(v, a, b) {
  return Math.min(b, Math.max(a, v))
}
function set(v) {
  model.value = clamp(Math.round(v / effectiveStep.value) * effectiveStep.value, props.min, props.max)
}

const drag = ref(null)
function onDown(e) {
  if (props.disabled) return
  e.currentTarget.setPointerCapture(e.pointerId)
  drag.value = { y: e.clientY, v: value.value }
}
function onMove(e) {
  if (!drag.value) return
  const fine = e.shiftKey ? 0.2 : 1
  set(drag.value.v + ((drag.value.y - e.clientY) / 160) * (props.max - props.min) * fine)
}
function onUp() {
  drag.value = null
}
function onKey(e) {
  const big = (props.max - props.min) / 10
  const map = {
    ArrowUp: effectiveStep.value,
    ArrowRight: effectiveStep.value,
    ArrowDown: -effectiveStep.value,
    ArrowLeft: -effectiveStep.value,
    PageUp: big,
    PageDown: -big,
  }
  if (map[e.key] !== undefined) {
    e.preventDefault()
    set(value.value + map[e.key])
  } else if (e.key === 'Home') {
    e.preventDefault()
    set(props.min)
  } else if (e.key === 'End') {
    e.preventDefault()
    set(props.max)
  }
}
function onDoubleClick() {
  if (props.resetValue != null) set(props.resetValue)
}
</script>

<template>
  <div class="d-inline-flex flex-column align-items-center gap-1 user-select-none">
    <div
      class="knob-dial"
      role="slider"
      :tabindex="disabled ? -1 : 0"
      :aria-label="label"
      :aria-valuemin="min"
      :aria-valuemax="max"
      :aria-valuenow="value"
      :aria-valuetext="shown"
      :style="{ width: `${size}px`, height: `${size}px` }"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @keydown="onKey"
      @dblclick="onDoubleClick"
    >
      <svg :width="size" :height="size" :viewBox="`0 0 ${size} ${size}`" aria-hidden="true">
        <circle :cx="c" :cy="c" :r="r - 7" fill="var(--bs-tertiary-bg)" stroke="var(--bs-border-color)" stroke-width="1" />
        <circle
          :cx="c"
          :cy="c"
          :r="r"
          fill="none"
          stroke="var(--bs-secondary-bg)"
          :stroke-width="sw"
          stroke-linecap="round"
          :stroke-dasharray="`${0.75 * C} ${C}`"
          :transform="`rotate(135 ${c} ${c})`"
        />
        <circle
          v-if="pctv > 0.001"
          :cx="c"
          :cy="c"
          :r="r"
          fill="none"
          :stroke="trackColor"
          :stroke-width="sw"
          stroke-linecap="round"
          :stroke-dasharray="`${0.75 * C * pctv} ${C}`"
          :transform="`rotate(135 ${c} ${c})`"
        />
        <line
          v-bind="tickInner"
          stroke="var(--bs-body-color)"
          stroke-width="2.5"
          stroke-linecap="round"
        />
      </svg>
    </div>
    <span class="font-monospace small">{{ shown }}</span>
    <span class="text-uppercase small fw-semibold text-body-secondary">{{ label }}</span>
  </div>
</template>

<style scoped>
/* No Bootstrap equivalent for a draggable rotary dial. */
.knob-dial {
  cursor: ns-resize;
  touch-action: none;
}
.knob-dial:focus-visible {
  outline: 2px solid var(--bs-emphasis-color);
  outline-offset: 3px;
  border-radius: 50%;
}
</style>
