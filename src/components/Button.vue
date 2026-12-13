<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'

// Text buttons for actions outside the transport (Start session, Save, Undo
// layer, Clear all). Record/overdub/play/stop live in TransportButton instead.
const props = defineProps({
  variant: { type: String, default: 'secondary' }, // primary | secondary | ghost | danger
  size: { type: String, default: 'md' }, // sm | md | lg
  icon: { type: String, default: '' },
  iconRight: { type: String, default: '' },
  loading: { type: Boolean, default: false },
  block: { type: Boolean, default: false },
})

const variantClass = computed(() => ({
  primary: 'btn-primary',
  danger: 'btn-outline-danger',
  // secondary and ghost are plain Bootstrap surfaces, not semantic colors —
  // README: secondary is the bg-200/ink/line everyday button, ghost is the
  // same button with a transparent (not raised) resting background.
  secondary: 'btn-omb-secondary border bg-body-secondary text-body',
  ghost: 'btn-omb-ghost text-body',
}[props.variant] || 'btn-omb-secondary border bg-body-secondary text-body'))

const sizeClass = computed(() => ({ sm: 'btn-sm', lg: 'btn-lg' }[props.size] || ''))
const iconSize = computed(() => (props.size === 'sm' ? 16 : 18))

defineOptions({ inheritAttrs: false })
</script>

<template>
  <button
    type="button"
    v-bind="$attrs"
    class="btn d-inline-flex align-items-center justify-content-center gap-2 fw-medium"
    :class="[variantClass, sizeClass, { 'w-100': block }]"
    :disabled="$attrs.disabled || loading"
    :aria-busy="loading || undefined"
  >
    <span v-if="loading" class="spinner-border spinner-border-sm" aria-hidden="true" />
    <Icon v-else-if="icon" :name="icon" :size="iconSize" />
    <span v-if="$slots.default"><slot /></span>
    <Icon v-if="iconRight" :name="iconRight" :size="iconSize" />
  </button>
</template>

<style scoped>
/* Bootstrap has no "ghost" button style (transparent at rest, raised surface
   on hover) — the one bit of custom CSS this component needs. */
.btn-omb-ghost {
  background-color: transparent;
  border-color: transparent;
}
.btn-omb-ghost:hover:not(:disabled) {
  background-color: var(--bs-secondary-bg);
}
.btn-omb-secondary:hover:not(:disabled) {
  background-color: var(--bs-tertiary-bg);
}
</style>
