<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({
  label: { type: String, default: '' },
  options: { type: Array, default: () => [] },
  placeholder: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  align: { type: String, default: 'left' }, // left | right
  width: { type: [Number, String], default: null },
})

const model = defineModel()

const normalizedOptions = computed(() =>
  (props.options || []).map((o) => (typeof o === 'string' ? { value: o, label: o } : o)),
)
const selected = computed(() => normalizedOptions.value.find((o) => o.value === model.value))
const widthStyle = computed(() =>
  props.width ? { width: typeof props.width === 'number' ? `${props.width}px` : props.width } : undefined,
)

function choose(opt) {
  if (opt.disabled) return
  model.value = opt.value
}
</script>

<template>
  <div class="dropdown" :style="widthStyle">
    <span v-if="label" class="form-label text-uppercase small fw-semibold text-body-secondary d-block">{{ label }}</span>
    <button
      class="btn border bg-body-secondary text-body d-flex align-items-center w-100 text-start"
      type="button"
      data-bs-toggle="dropdown"
      aria-expanded="false"
      :disabled="disabled"
    >
      <Icon v-if="selected?.icon" :name="selected.icon" :size="18" class="me-2" />
      <span class="flex-grow-1 text-truncate" :class="{ 'text-body-secondary': !selected }">
        {{ selected ? selected.label : (placeholder || 'Choose…') }}
      </span>
      <Icon name="chevron-down" :size="18" class="ms-2" />
    </button>
    <ul class="dropdown-menu" :class="{ 'dropdown-menu-end': align === 'right' }" style="min-width: 100%">
      <li v-for="opt in normalizedOptions" :key="String(opt.value)">
        <button
          class="dropdown-item d-flex align-items-center gap-2"
          type="button"
          :class="{ active: opt.value === model, disabled: opt.disabled }"
          :disabled="opt.disabled"
          @click="choose(opt)"
        >
          <Icon v-if="opt.icon" :name="opt.icon" :size="18" />
          <span class="flex-grow-1 text-truncate">{{ opt.label }}</span>
          <span v-if="opt.hint" class="font-monospace small text-body-secondary">{{ opt.hint }}</span>
          <Icon v-if="opt.value === model" name="check" :size="16" />
        </button>
      </li>
    </ul>
  </div>
</template>
