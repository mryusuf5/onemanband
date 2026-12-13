<script setup>
import { useId } from 'vue'

defineProps({
  label: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})

const model = defineModel({ type: Boolean, default: false })

const id = useId()
</script>

<template>
  <div class="form-check form-switch">
    <input :id="id" v-model="model" class="form-check-input" type="checkbox" role="switch" :disabled="disabled">
    <label v-if="label" class="form-check-label" :for="id">{{ label }}</label>
  </div>
</template>
