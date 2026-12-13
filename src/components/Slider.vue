<script setup>
import { computed, useId } from 'vue'

const props = defineProps({
  label: { type: String, default: '' },
  min: { type: Number, default: 0 },
  max: { type: Number, default: 100 },
  step: { type: Number, default: 1 },
  format: { type: Function, default: null },
  track: { type: Number, default: undefined }, // 1-6, loop layer color
})

const model = defineModel({ type: Number, default: 0 })

const id = useId()

const shown = computed(() => (props.format ? props.format(model.value) : String(model.value)))

// Bootstrap has no range "fill color" utility, but the native `accent-color`
// property themes a range input's track/thumb with zero custom CSS.
const accentStyle = computed(() => ({
  accentColor: props.track ? `var(--bs-track-${((props.track - 1) % 6) + 1})` : 'var(--bs-primary)',
}))
</script>

<template>
  <div>
    <div class="d-flex justify-content-between align-items-baseline">
      <label v-if="label" :for="id" class="form-label text-uppercase small fw-semibold text-body-secondary mb-0">
        {{ label }}
      </label>
      <output :for="id" class="font-monospace small">{{ shown }}</output>
    </div>
    <input
      :id="id"
      v-model.number="model"
      type="range"
      class="form-range"
      :min="min"
      :max="max"
      :step="step"
      :style="accentStyle"
      :aria-valuetext="shown"
    >
  </div>
</template>
