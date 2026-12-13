<script setup>
import { computed } from 'vue'

// Input/output level meter. Built from Bootstrap 5.3's `.progress-stacked`
// (a row of adjacent progress bars) rather than any bespoke meter markup.
const props = defineProps({
  level: { type: Number, required: true }, // 0..1
  peak: { type: Number, default: null }, // 0..1
  segments: { type: Number, default: 16 },
  orientation: { type: String, default: 'vertical' }, // vertical | horizontal
  length: { type: [Number, String], default: null },
  label: { type: String, default: '' },
})

function clamp(v, a, b) {
  return Math.min(b, Math.max(a, v))
}

const lit = computed(() => Math.round(clamp(props.level, 0, 1) * props.segments))
const hotFrom = computed(() => Math.floor(props.segments * 0.75))
const peakIndex = computed(() =>
  props.peak != null ? Math.min(props.segments - 1, Math.round(clamp(props.peak, 0, 1) * props.segments) - 1) : -1,
)

const segmentClasses = computed(() =>
  Array.from({ length: props.segments }, (_, i) => {
    const on = i < lit.value
    const hot = i >= hotFrom.value
    const isPeak = i === peakIndex.value && i >= lit.value
    if (isPeak) return 'bg-body-tertiary border border-body-secondary'
    if (on && hot && i === props.segments - 1) return 'bg-danger'
    if (on && hot) return 'bg-body-emphasis'
    if (on) return 'bg-success'
    return 'bg-body-secondary'
  }),
)

const lengthValue = computed(() => {
  const l = props.length ?? (props.orientation === 'vertical' ? 120 : 160)
  return typeof l === 'number' ? `${l}px` : l
})

const containerStyle = computed(() =>
  props.orientation === 'vertical'
    ? { width: '6px', height: lengthValue.value }
    : { height: '6px', width: lengthValue.value },
)
</script>

<template>
  <div
    class="progress-stacked"
    :class="orientation === 'vertical' ? 'meter-vertical' : 'meter-horizontal'"
    :style="containerStyle"
    role="meter"
    :aria-label="label || 'Level'"
    aria-valuemin="0"
    aria-valuemax="1"
    :aria-valuenow="level"
  >
    <div v-for="(cls, i) in segmentClasses" :key="i" class="progress meter-seg" role="presentation">
      <div class="progress-bar" :class="cls" />
    </div>
  </div>
</template>

<style scoped>
/* Bootstrap's progress-stacked is horizontal-only and has no inter-segment
   gap, so orientation and the small gap between segments are custom. */
.meter-vertical {
  flex-direction: column-reverse;
}
.meter-seg {
  background: none;
}
.meter-vertical .meter-seg {
  width: 100%;
  margin-bottom: 2px;
}
.meter-vertical .meter-seg:first-child {
  margin-bottom: 0;
}
.meter-horizontal .meter-seg {
  height: 100%;
  margin-right: 2px;
}
.meter-horizontal .meter-seg:last-child {
  margin-right: 0;
}
</style>
