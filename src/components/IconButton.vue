<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'

// A square icon-only button: toolbar actions, loop lane mute/solo, menu
// triggers. Always carries an accessible label (becomes aria-label + title).
const props = defineProps({
  icon: { type: String, required: true },
  label: { type: String, required: true },
  variant: { type: String, default: 'ghost' }, // ghost | secondary
  size: { type: String, default: 'md' }, // sm | md
  active: { type: Boolean, default: undefined },
})

defineOptions({ inheritAttrs: false })

const variantClass = computed(() =>
  props.variant === 'secondary' ? 'border bg-body-secondary text-body' : 'bg-transparent text-body',
)
</script>

<template>
  <button
    type="button"
    v-bind="$attrs"
    class="btn icon-btn d-inline-grid p-0 rounded"
    :class="[variantClass, { 'icon-btn-sm': size === 'sm', active }]"
    :aria-label="label"
    :title="label"
    :aria-pressed="active"
    :disabled="$attrs.disabled"
  >
    <Icon :name="icon" :size="size === 'sm' ? 18 : 20" class="mx-auto" />
  </button>
</template>

<style scoped>
/* Bootstrap has no fixed-size square icon-button utility, so this is the one
   bit of custom CSS: the 44px (`hit-min`) / 36px square. */
.icon-btn {
  width: 2.75rem;
  height: 2.75rem;
  place-items: center;
}
.icon-btn-sm {
  width: 2.25rem;
  height: 2.25rem;
}
.icon-btn:hover:not(:disabled) {
  background-color: var(--bs-secondary-bg) !important;
  color: var(--bs-emphasis-color) !important;
}
.icon-btn.active {
  background-color: var(--bs-tertiary-bg) !important;
  color: var(--bs-primary-text-emphasis) !important;
}
</style>
