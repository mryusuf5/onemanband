<script setup>
import { useId } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({
  label: { type: String, default: '' },
  hint: { type: String, default: '' },
  error: { type: String, default: '' },
  prefix: { type: String, default: '' }, // icon name
  suffix: { type: String, default: '' },
})

defineOptions({ inheritAttrs: false })

const model = defineModel({ type: String, default: '' })

const id = useId()
</script>

<template>
  <div>
    <label v-if="label" :for="id" class="form-label text-uppercase small fw-semibold text-body-secondary">
      {{ label }}
    </label>
    <div class="input-group">
      <span v-if="prefix" class="input-group-text bg-body-secondary">
        <Icon :name="prefix" :size="18" />
      </span>
      <input
        :id="id"
        v-model="model"
        v-bind="$attrs"
        type="text"
        class="form-control"
        :class="{ 'is-invalid': error }"
        :aria-invalid="error ? 'true' : undefined"
      >
      <span v-if="suffix" class="input-group-text font-monospace small">{{ suffix }}</span>
    </div>
    <div v-if="error" class="invalid-feedback d-block">{{ error }}</div>
    <div v-else-if="hint" class="form-text">{{ hint }}</div>
  </div>
</template>
