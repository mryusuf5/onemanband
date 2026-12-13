<script setup>
import Icon from './Icon.vue'
import IconButton from './IconButton.vue'

defineProps({
  items: { type: Array, default: () => [] }, // { label, icon, shortcut, danger, disabled, onSelect } | '-'
  label: { type: String, default: 'More' },
  icon: { type: String, default: 'more' },
  variant: { type: String, default: 'ghost' }, // ghost | secondary
  align: { type: String, default: 'right' }, // left | right
})
</script>

<template>
  <div class="dropdown">
    <IconButton :icon="icon" :label="label" :variant="variant" data-bs-toggle="dropdown" aria-expanded="false" />
    <ul class="dropdown-menu" :class="{ 'dropdown-menu-end': align !== 'left' }">
      <template v-for="(it, i) in items" :key="i">
        <li v-if="it === '-'"><hr class="dropdown-divider" /></li>
        <li v-else>
          <button
            class="dropdown-item d-flex align-items-center gap-2"
            type="button"
            :class="{ 'text-danger': it.danger, disabled: it.disabled }"
            :disabled="it.disabled"
            @click="it.onSelect && it.onSelect()"
          >
            <Icon v-if="it.icon" :name="it.icon" :size="18" />
            <span class="flex-grow-1">{{ it.label }}</span>
            <kbd v-if="it.shortcut" class="font-monospace small">{{ it.shortcut }}</kbd>
          </button>
        </li>
      </template>
    </ul>
  </div>
</template>
