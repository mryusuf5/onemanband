<script setup>
import { ref } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({
  min: { type: Number, default: 40 },
  max: { type: Number, default: 240 },
  label: { type: String, default: 'Tempo' },
})

defineEmits(['tap'])

const model = defineModel({ default: 120 })
const draft = ref(null)

function clamp(v) {
  return Math.min(props.max, Math.max(props.min, v))
}

function onInput(e) {
  draft.value = e.target.value.replace(/[^0-9]/g, '')
}
function commit() {
  const n = Math.round(Number(draft.value))
  if (draft.value !== null && !Number.isNaN(n)) model.value = clamp(n)
  draft.value = null
}
function step(n) {
  model.value = clamp(model.value + n)
}
function bump(n, e) {
  model.value = clamp(model.value + n * (e.shiftKey ? 10 : 1))
}
</script>

<template>
  <div>
    <label class="form-label text-uppercase small fw-semibold text-body-secondary">{{ label }}</label>
    <div class="d-flex align-items-center gap-2">
      <div class="input-group" style="width: auto">
        <button class="btn border bg-body-secondary" type="button" aria-label="Slower" @click="step(-1)">
          <Icon name="minus" :size="18" />
        </button>
        <input
          type="text"
          inputmode="numeric"
          class="form-control text-end font-monospace fw-medium"
          style="max-width: 4.5rem"
          :value="draft !== null ? draft : String(model)"
          @input="onInput"
          @blur="commit"
          @keydown.enter="commit"
          @keydown.up.prevent="bump(1, $event)"
          @keydown.down.prevent="bump(-1, $event)"
        >
        <span class="input-group-text font-monospace small">BPM</span>
        <button class="btn border bg-body-secondary" type="button" aria-label="Faster" @click="step(1)">
          <Icon name="plus" :size="18" />
        </button>
      </div>
      <button type="button" class="btn border bg-body-secondary" @click="$emit('tap')">Tap</button>
    </div>
  </div>
</template>
