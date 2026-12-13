<script setup>
import { computed, useId } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({
  options: { type: Array, required: true }, // Array<{value,label,icon?,hint?,disabled?} | string>
  label: { type: String, required: true },
  showLabel: { type: Boolean, default: false },
  size: { type: String, default: 'md' }, // sm | md
})

const normOptions = computed(() =>
  props.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)),
)

const model = defineModel({ default: undefined })
if (model.value === undefined && normOptions.value[0]) {
  model.value = normOptions.value[0].value
}

const id = useId()
</script>

<template>
  <div>
    <span v-if="showLabel" class="form-label text-uppercase small fw-semibold text-body-secondary d-block">
      {{ label }}
    </span>
    <div class="btn-group" role="group" :aria-label="label">
      <template v-for="(opt, i) in normOptions" :key="String(opt.value)">
        <input
          :id="`${id}-${i}`"
          v-model="model"
          type="radio"
          class="btn-check"
          autocomplete="off"
          :value="opt.value"
          :disabled="opt.disabled"
        >
        <label class="btn btn-outline-secondary d-inline-flex align-items-center gap-2" :class="{ 'btn-sm': size === 'sm' }" :for="`${id}-${i}`">
          <Icon v-if="opt.icon" :name="opt.icon" :size="16" />
          {{ opt.label }}
        </label>
      </template>
    </div>
  </div>
</template>
