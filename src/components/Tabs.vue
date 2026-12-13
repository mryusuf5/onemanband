<script setup>
import { computed, ref } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({
  tabs: { type: Array, default: () => [] }, // { id, label, icon, count, panelId }
  label: { type: String, default: '' },
})

// `defineModel`'s options object is hoisted at compile time and can't read
// `props`, so the "first tab" fallback lives in the `active` computed below.
const model = defineModel()
const active = computed(() => model.value ?? props.tabs[0]?.id)

const buttonRefs = ref([])
function setRef(el, i) {
  buttonRefs.value[i] = el
}
function onKey(e, i) {
  const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!dir) return
  e.preventDefault()
  const n = (i + dir + props.tabs.length) % props.tabs.length
  model.value = props.tabs[n].id
  buttonRefs.value[n]?.focus()
}
</script>

<template>
  <ul class="nav nav-underline" role="tablist" :aria-label="label">
    <li class="nav-item" role="presentation" v-for="(tab, i) in tabs" :key="tab.id">
      <button
        :ref="(el) => setRef(el, i)"
        class="nav-link d-flex align-items-center gap-2"
        type="button"
        role="tab"
        :class="{ active: tab.id === active }"
        :aria-selected="tab.id === active"
        :aria-controls="tab.panelId"
        :tabindex="tab.id === active ? 0 : -1"
        @click="model = tab.id"
        @keydown="onKey($event, i)"
      >
        <Icon v-if="tab.icon" :name="tab.icon" :size="18" />
        {{ tab.label }}
        <span v-if="tab.count != null" class="badge rounded-pill text-bg-secondary">{{ tab.count }}</span>
      </button>
    </li>
  </ul>
</template>
