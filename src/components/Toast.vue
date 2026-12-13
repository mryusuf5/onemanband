<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'
import Button from './Button.vue'

// A single always-visible toast card (Bootstrap's `.toast`, shown statically —
// this component displays a message, it doesn't manage a notification queue).
const props = defineProps({
  tone: { type: String, default: 'neutral' }, // neutral | brand | record | overdub | warning
  title: { type: String, default: '' },
  icon: { type: String, default: '' },
  action: { type: Object, default: null }, // { label, onClick }
  dismissible: { type: Boolean, default: true },
})

defineEmits(['close'])

const DEFAULT_ICON = { neutral: 'info', brand: 'check', record: 'mic', overdub: 'loop', warning: 'alert' }
const ICON_COLOR = { neutral: 'text-body-secondary', brand: 'text-primary', record: 'text-danger', overdub: 'text-warning', warning: 'text-warning' }

const resolvedIcon = computed(() => props.icon || DEFAULT_ICON[props.tone] || 'info')
const iconColorClass = computed(() => ICON_COLOR[props.tone] || 'text-body-secondary')
</script>

<template>
  <div
    class="toast d-flex align-items-center show"
    :role="tone === 'warning' ? 'alert' : 'status'"
    style="width: min(400px, 100%)"
  >
    <Icon :name="resolvedIcon" :size="20" class="ms-3" :class="iconColorClass" />
    <div class="toast-body flex-grow-1">
      <div v-if="title" class="fw-semibold">{{ title }}</div>
      <div v-if="$slots.default" class="small text-body-secondary"><slot /></div>
    </div>
    <Button v-if="action" variant="ghost" size="sm" class="me-2" @click="action.onClick">{{ action.label }}</Button>
    <button
      v-if="dismissible"
      type="button"
      class="btn-close me-2"
      aria-label="Dismiss"
      @click="$emit('close')"
    />
  </div>
</template>
